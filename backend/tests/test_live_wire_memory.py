"""Draft Wire refresh: news files are streamed, and only one refresh runs at a time. No network or database.
Usage: python backend/tests/test_live_wire_memory.py"""
import io
import os
import sys
import threading
import time
import tracemalloc
import zipfile

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))
from backend.apps import live_wire_feed as feed  # noqa: E402

failed = []
NOW = 1_798_000_000.0


def check(ok, label):
    print(("PASS  " if ok else "FAIL  ") + label)
    if not ok:
        failed.append(label)


def line(title, number, filler="x"):
    cols = [filler] * 27
    cols[1], cols[3], cols[4] = "20261224230000", "example.com", f"https://example.com/{number}"
    cols[26] = f"<PAGE_TITLE>{title}</PAGE_TITLE>"
    return "\t".join(cols).encode("utf-8")


def archive(data):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as target:
        target.writestr("a.csv", data)
    return out.getvalue()


def busy(_url):
    raise RuntimeError("index busy")


def run_together(count, call):
    results = [None] * count

    def one(position):
        try:
            results[position] = call()
        except Exception as error:
            results[position] = error

    threads = [threading.Thread(target=one, args=(i,)) for i in range(count)]
    [t.start() for t in threads]
    [t.join(30) for t in threads]
    return results


class Source:
    def __init__(self, data, delay=0.05):
        self.data, self.delay, self.calls, self.inside, self.most = data, delay, 0, 0, 0
        self.lock = threading.Lock()

    def __call__(self, _url):
        with self.lock:
            self.calls += 1
            self.inside += 1
            self.most = max(self.most, self.inside)
        time.sleep(self.delay)
        with self.lock:
            self.inside -= 1
        if self.data is None:
            raise OSError("no file")
        return self.data


def fetch(source, now=NOW):
    return feed.fetch_live_wire_feed(busy, {}, now, lambda _s: None, source)


# Parsing: odd bytes, a carriage return inside a line, short lines and no final newline.
sample = b"\n".join([line("NFL caf\u00e9 \U0001F3C8 &amp; quarterback news", 1), b"short\tline", line("NFL draft\rprospect notes", 2),
                     line("Cooking tips", 3), line("NFL wealth advisor", 4), line("Mock draft ", 5).replace(b"Mock", b"\xff Mock")])
feed.reset_cache()
rows = feed._gkg_football_rows("slot", lambda _u: archive(sample))
check([r["url"][-1] for r in rows] == ["1", "2", "5"], "football rows kept, others and short lines skipped")
check(rows[0]["title"] == "NFL caf\u00e9 \U0001F3C8 & quarterback news" and rows[1]["title"] == "NFL draft\rprospect notes" and rows[2]["title"] == "\ufffd Mock draft",
      "titles decoded as before")

# Memory: unpacking a large file must not hold it whole.
big = b"\n".join(line("Cooking tips", i, "word " * 60) for i in range(3000)) + b"\n" + line("NFL draft notes", 1)
packed = archive(big)
feed.reset_cache()
tracemalloc.start()
feed._gkg_football_rows("big", lambda _u: packed)
peak = tracemalloc.get_traced_memory()[1]
tracemalloc.stop()
check(peak < len(big) / 4, f"streamed: peak {peak / 2**20:.1f} MB for a {len(big) / 2**20:.0f} MB file")

# After a restart: eight visitors at once share one refresh.
feed.reset_cache()
source = Source(archive(sample))
results = run_together(8, lambda: fetch(source))
check(source.calls == feed.GKG_FILES_COLD_START and source.most == 1, f"cold start: one refresh for eight visitors ({source.calls} files)")
check(all(isinstance(r, dict) and r["items"] for r in results), "cold start: every visitor gets the stories")

# When a refresh is due: one visitor refreshes, the rest get the last result without waiting.
gate, started = threading.Event(), threading.Event()


def slow(_url):
    started.set()
    gate.wait(10)
    return archive(sample)


later = NOW + feed.REFRESH_SECONDS + 1
refresher = threading.Thread(target=lambda: fetch(slow, later))
refresher.start()
started.wait(10)
before = time.monotonic()
others = run_together(5, lambda: fetch(slow, later))
check(time.monotonic() - before < 2 and all(isinstance(r, dict) and r["items"] for r in others), "refresh due: others get the last result at once")
gate.set()
refresher.join(30)
check(feed._cache["at"] == later, "refresh due: the new result is stored")

# Failures.
feed._gkg_rows.clear()
check(fetch(Source(None, 0), later + feed.REFRESH_SECONDS + 1)["items"] != [], "failed refresh keeps the last good result")
real = feed._fetch_uncached
attempts = []


def broken(*_args):
    attempts.append(1)
    time.sleep(0.3)
    raise OSError("source down")


feed.reset_cache()
feed._fetch_uncached = broken
results = run_together(6, lambda: fetch(None))
check(len(attempts) == 1 and all(isinstance(r, Exception) for r in results), f"cold-start failure is shared, not repeated ({len(attempts)} attempt)")
feed._fetch_uncached = real
check(fetch(Source(archive(sample), 0))["items"] != [], "the next visitor after a failure can refresh")

print("FAILED: " + "; ".join(failed) if failed else "ALL PASSED")
sys.exit(1 if failed else 0)
