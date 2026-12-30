"""Short-lived shared answers for public lists that are the same for everyone (players, teams, draft slots).

Every draft that opens asks for the same lists. Each answer is kept for TTL_SECONDS as the exact bytes FastAPI would
send, so a repeat costs no database query and almost no processing. An administrator's change clears them at once.
"""
import json
import threading
import time

from fastapi import Response
from fastapi.encoders import jsonable_encoder
from pydantic import TypeAdapter

TTL_SECONDS = 60.0
MAX_ENTRIES = 32
_lock = threading.Lock()
_entries: dict = {}
_generation = {"value": 0}


def clear() -> None:
    with _lock:
        _generation["value"] += 1
        _entries.clear()


def cached_list(key: tuple, schema, build, headers: dict | None = None) -> Response:
    now = time.monotonic()
    with _lock:
        entry = _entries.get(key)
        generation = _generation["value"]
    if entry is None or now >= entry[0]:
        adapter = TypeAdapter(list[schema])
        rows = adapter.dump_python(adapter.validate_python(build(), from_attributes=True), mode="json")
        body = json.dumps(jsonable_encoder(rows), ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode("utf-8")
        entry = (now + TTL_SECONDS, body)
        with _lock:
            if generation == _generation["value"]:  # never keep a list read before a change
                if len(_entries) >= MAX_ENTRIES:
                    _entries.clear()
                _entries[key] = entry
    return Response(content=entry[1], media_type="application/json", headers=headers)
