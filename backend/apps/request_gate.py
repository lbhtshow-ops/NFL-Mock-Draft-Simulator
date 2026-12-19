"""Request gate: keeps the API from locking up when many members use it at the same time.

Why: the API answers most requests on a pool of worker threads (40) but has only 15 database connections. A request
keeps its connection until its response has been prepared, and preparing the response needs a worker thread again.
Under a burst, every thread can be taken by new requests waiting for a connection while every connection is held by
requests waiting for a thread: nothing moves until the 30 s connection timeout fails them (load test 2026-12-18:
25 members opening drafts within 3 s; 13 of 25 drafts never opened).

The gate lets at most ``limit`` requests into the application at once, fewer than the database connections, so a
request inside the gate never waits for a connection. Requests beyond the limit wait at the gate without holding a
thread or a connection, in arrival order. A request that cannot get in within ``wait_seconds`` is answered 503
before the application sees it, so nothing it asked for was done.

Health checks pass straight through, so the hosting platform never restarts a busy (healthy) server.
"""

import asyncio
import json
import os
import time
from collections import deque

DEFAULT_LIMIT = 12
DEFAULT_WAIT_SECONDS = 20.0
EXEMPT_PATHS = frozenset({"/health"})
BUSY_DETAIL = "The simulator is busy right now. Please try again in a moment."


def configured_limit(connection_capacity: int) -> int:
    """LBHT_REQUEST_CONCURRENCY, default 12; must leave at least 2 connections for work outside requests."""
    raw = os.getenv("LBHT_REQUEST_CONCURRENCY", "").strip()
    limit = int(raw) if raw else DEFAULT_LIMIT
    if not 1 <= limit <= connection_capacity - 2:
        raise RuntimeError(f"LBHT_REQUEST_CONCURRENCY must be between 1 and {connection_capacity - 2} (database connections minus 2)")
    return limit


def configured_wait_seconds() -> float:
    raw = os.getenv("LBHT_REQUEST_GATE_WAIT_SECONDS", "").strip()
    wait = float(raw) if raw else DEFAULT_WAIT_SECONDS
    if not 1 <= wait <= 120:
        raise RuntimeError("LBHT_REQUEST_GATE_WAIT_SECONDS must be between 1 and 120")
    return wait


# Members' requests in the application right now, and when the last one finished (read by the V25.7 grading worker,
# which waits for a quiet moment before background work; see evaluation_worker.yield_to_requests).
_activity = {"inside": 0, "last": 0.0}


def recently_active(window_seconds: float) -> bool:
    return _activity["inside"] > 0 or time.monotonic() - _activity["last"] < window_seconds


class RequestGate:
    """Pure ASGI middleware (no buffering of request or response bodies)."""

    def __init__(self, app, limit: int, wait_seconds: float):
        self.app = app
        self.limit = limit
        self.wait_seconds = wait_seconds
        # Own first-come-first-served queue (not asyncio.Semaphore + wait_for): a place is either handed to a waiter
        # or returned to the free count, never lost, whatever the Python version and however a wait ends
        # (time limit, client gone, both at the same instant).
        self._free = limit
        self._waiters = deque()
        self.inside = 0
        self.peak_inside = 0
        self.turned_away = 0

    async def _enter(self) -> bool:
        if self._free > 0 and not self._waiters:
            self._free -= 1
            return True
        place = asyncio.get_running_loop().create_future()
        self._waiters.append(place)
        try:
            await asyncio.wait_for(asyncio.shield(place), self.wait_seconds)
            return True
        except asyncio.TimeoutError:
            if place.done() and not place.cancelled():
                return True  # handed a place at the same instant the time ran out: take it
            place.cancel()
            return False
        except BaseException:
            if place.done() and not place.cancelled():
                self._leave()  # handed a place, but the request is gone: pass it on
            else:
                place.cancel()
            raise
        finally:
            if not place.done() or place.cancelled():
                try:
                    self._waiters.remove(place)
                except ValueError:
                    pass

    def _leave(self) -> None:
        while self._waiters:
            place = self._waiters.popleft()
            if not place.done():
                place.set_result(True)
                return
        self._free += 1

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope.get("path") in EXEMPT_PATHS:
            await self.app(scope, receive, send)
            return
        if not await self._enter():
            self.turned_away += 1
            await _busy(send)
            return
        self.inside += 1
        _activity["inside"] += 1
        self.peak_inside = max(self.peak_inside, self.inside)
        try:
            await self.app(scope, receive, send)
        finally:
            self.inside -= 1
            _activity["inside"] -= 1
            _activity["last"] = time.monotonic()
            self._leave()


async def _busy(send):
    body = json.dumps({"detail": BUSY_DETAIL}).encode("utf-8")
    await send({"type": "http.response.start", "status": 503, "headers": [
        (b"content-type", b"application/json"), (b"content-length", str(len(body)).encode("ascii")),
        (b"retry-after", b"5"), (b"cache-control", b"no-store")]})
    await send({"type": "http.response.body", "body": body})
