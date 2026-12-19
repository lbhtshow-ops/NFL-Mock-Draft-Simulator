"""V25.7 grading worker (V25_7_FINAL_DESIGN.md sections 5.2 and 5.4).

A background thread in the backend process. It takes one job at a time from the durable queue (evaluation_jobs) and
grades it in one reused Node process (backend/evaluator/grader.mjs) with the evaluator file and inventory recorded at
completion. Memory protection:
- one grade at a time; the grader's heap is capped (--max-old-space-size=128) and the process is replaced if its
  resident memory passes 192 MB, after any timeout or error, and after 500 jobs;
- 10 seconds per grade, then the process is killed and the job retried later (nothing stored);
- before each job, if the container reports under 200 MB free, the worker waits 15 seconds and checks again.

Grading runs only while EVALUATION_SERVER_GRADING=on. Turning it off pauses the worker: jobs keep queueing, stored
grades keep showing, and nothing is ever regraded in the browser (section 8.1).

While EVALUATION_SERVER_CAPTURE=on the worker also finishes captures (evaluation_capture.finish_next_capture) before
grading, whether or not grading is on, so the final pick's request only writes one small row.
Members' requests go first (Render gives the service half a CPU, design section 13): before each capture or grade the
worker waits until no request has been in the application for QUIET_SECONDS, for at most YIELD_MAX_SECONDS (so under
constant traffic it still does one piece of work every few seconds), and the Node grader runs at lower CPU priority.
"""
import gzip
import hashlib
import json
import logging
import os
import queue
import shutil
import subprocess
import threading
import time
import uuid
from pathlib import Path

from . import evaluation_capture as capture
from . import request_gate
from . import evaluation_jobs as jobs

log = logging.getLogger("lbht.evaluation_worker")
GRADING_FLAG = "EVALUATION_SERVER_GRADING"
EVALUATOR_DIR = Path(__file__).resolve().parents[1] / "evaluator"
GRADER_SCRIPT = EVALUATOR_DIR / "grader.mjs"
HEAP_MB = 128
RSS_LIMIT = 192 * 1024 * 1024
GRADE_TIMEOUT_SECONDS = 10
JOBS_PER_PROCESS = 500
POLL_SECONDS = 5
HEADROOM_BYTES = 200 * 1024 * 1024
HEADROOM_WAIT_SECONDS = 15
QUIET_SECONDS = 0.25
YIELD_MAX_SECONDS = 5.0


def grading_enabled() -> bool:
    return os.getenv(GRADING_FLAG, "").strip().lower() == "on"


def node_executable() -> str:
    found = os.getenv("LBHT_NODE_PATH") or shutil.which("node")
    if not found:
        raise FileNotFoundError("Node.js was not found (set LBHT_NODE_PATH)")
    return found


def free_memory_bytes() -> int | None:
    """Free memory under the container's limit (cgroup v2, then v1), or None when the limit cannot be read."""
    for limit_file, used_file in (("/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory.current"),
                                  ("/sys/fs/cgroup/memory/memory.limit_in_bytes", "/sys/fs/cgroup/memory/memory.usage_in_bytes")):
        try:
            limit = Path(limit_file).read_text().strip()
            used = int(Path(used_file).read_text().strip())
        except (OSError, ValueError):
            continue
        if limit == "max" or int(limit) > 1 << 60:
            return None
        return int(limit) - used
    return None


def _lower_priority(pid: int) -> None:
    """Members' requests first: the grader runs at lower CPU priority (best effort)."""
    try:
        if hasattr(os, "setpriority"):
            os.setpriority(os.PRIO_PROCESS, pid, 10)
        elif os.name == "nt":
            import ctypes
            kernel32 = ctypes.windll.kernel32
            kernel32.OpenProcess.restype = ctypes.c_void_p
            handle = kernel32.OpenProcess(0x0200, False, pid)  # PROCESS_SET_INFORMATION
            if handle:
                kernel32.SetPriorityClass(ctypes.c_void_p(handle), 0x4000)  # BELOW_NORMAL_PRIORITY_CLASS
                kernel32.CloseHandle(ctypes.c_void_p(handle))
    except Exception:  # priority is an optimisation, never a reason to fail
        log.debug("Could not lower grader priority", exc_info=True)


class GraderError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


class GraderProcess:
    """One reused Node grader. Replaced after a timeout, an error, high memory or JOBS_PER_PROCESS jobs."""

    def __init__(self):
        self.proc = None
        self.replies = None
        self.jobs = 0
        self.max_rss = 0

    def _start(self):
        self.proc = subprocess.Popen(
            [node_executable(), f"--max-old-space-size={HEAP_MB}", str(GRADER_SCRIPT)],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, encoding="utf-8", bufsize=1,
        )
        _lower_priority(self.proc.pid)
        self.replies = queue.Queue()
        self.jobs = 0
        stream, replies = self.proc.stdout, self.replies

        def pump():
            for line in stream:
                replies.put(line)
            replies.put(None)

        threading.Thread(target=pump, daemon=True, name="lbht-grader-pump").start()

    def stop(self):
        if self.proc is not None:
            try:
                self.proc.kill()
                self.proc.wait(timeout=5)
            except Exception:  # already gone
                pass
        self.proc = None

    def grade(self, bundle: Path, sha256: str, record: dict, inventory: list) -> dict:
        if self.proc is None or self.proc.poll() is not None or self.jobs >= JOBS_PER_PROCESS:
            self.stop()
            self._start()
        request_id = self.jobs = self.jobs + 1
        try:
            self.proc.stdin.write(json.dumps({"id": request_id, "bundle": str(bundle), "sha256": sha256, "record": record, "inventory": inventory}) + "\n")
            self.proc.stdin.flush()
        except OSError:
            self.stop()
            raise GraderError("GRADER_EXITED")
        try:
            line = self.replies.get(timeout=GRADE_TIMEOUT_SECONDS)
        except queue.Empty:
            self.stop()
            raise GraderError("TIMEOUT")
        if line is None:
            self.stop()
            raise GraderError("GRADER_EXITED")
        try:
            reply = json.loads(line)
        except ValueError:
            self.stop()
            raise GraderError("BAD_REPLY")
        self.max_rss = max(self.max_rss, int(reply.get("rss") or 0))
        if int(reply.get("rss") or 0) > RSS_LIMIT:
            self.stop()  # this result is still valid; the next job gets a fresh process
        if reply.get("id") != request_id:
            self.stop()
            raise GraderError("BAD_REPLY")
        if not reply.get("ok"):
            self.stop()
            raise GraderError(str(reply.get("code") or "GRADE_ERROR"))
        return reply["result"]


def _sha(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def process_one(db, grader: GraderProcess, worker_id: str) -> str | None:
    """Claim and grade one job. Returns READY, the retry state, or None when no job was due."""
    job = jobs.claim_next_job(db, worker_id)
    if job is None:
        return None
    try:
        inputs = jobs.load_job_inputs(db, job.id)
        db.rollback()
        record = json.loads(gzip.decompress(inputs.record_gzip))
        inventory = json.loads(gzip.decompress(inputs.rows_gzip))
        bundles = [path for path in (EVALUATOR_DIR / "bundles").glob(f"evaluator-*-{job.evaluator_sha256[:12]}.mjs.gz")]
        if len(bundles) != 1:
            raise GraderError("BUNDLE_MISSING")
        result = grader.grade(bundles[0], job.evaluator_sha256, record, inventory)
        if _sha(result["selectionFingerprint"]) != job.selection_fingerprint_sha256 or _sha(result["tradeInputs"]) != job.trade_inputs_sha256:
            raise GraderError("FINGERPRINT_MISMATCH")
        if not isinstance(result.get("evaluations"), list) or not result["evaluations"]:
            raise GraderError("EMPTY_RESULT")
    except GraderError as error:
        log.warning("Grading job %s failed: %s", job.id, error.code)
        return jobs.fail_job(db, job, worker_id, error.code)
    except Exception:
        log.exception("Grading job %s failed", job.id)
        db.rollback()
        return jobs.fail_job(db, job, worker_id, "WORKER_ERROR")
    stored = jobs.complete_job(db, job, worker_id, result["evaluationVersion"], result["evaluations"])
    return "READY" if stored else None


class GradingWorker:
    def __init__(self, session_factory):
        self.session_factory = session_factory
        self.worker_id = f"grader-{uuid.uuid4().hex[:12]}"
        self.stop_event = threading.Event()
        self.thread = None
        self.grader = GraderProcess()

    def start(self):
        if self.thread is None:
            self.thread = threading.Thread(target=self.run, daemon=True, name="lbht-grading-worker")
            self.thread.start()
            log.info("Grading worker %s started", self.worker_id)

    def stop(self):
        self.stop_event.set()
        capture.WAKE.set()
        if self.thread is not None:
            self.thread.join(timeout=15)
        self.grader.stop()

    def _step(self, work):
        deadline = time.monotonic() + YIELD_MAX_SECONDS
        while request_gate.recently_active(QUIET_SECONDS) and time.monotonic() < deadline and not self.stop_event.is_set():
            self.stop_event.wait(0.05)
        db = self.session_factory()
        try:
            return work(db)
        except Exception:
            log.exception("Grading worker loop error")
            return None
        finally:
            db.close()

    def run(self):
        while not self.stop_event.is_set():
            capture.WAKE.clear()
            busy = False
            if capture.capture_enabled():
                busy = self._step(capture.finish_next_capture) is not None
            wait = POLL_SECONDS
            if not grading_enabled():
                self.grader.stop()
            elif not busy:  # finish waiting captures first, then grade
                free = free_memory_bytes()
                if free is not None and free < HEADROOM_BYTES:
                    wait = HEADROOM_WAIT_SECONDS
                else:
                    busy = self._step(lambda db: process_one(db, self.grader, self.worker_id)) is not None
            if not busy:
                # nothing due: wait for a new capture or the next poll; resumes leftovers on every start
                capture.WAKE.wait(wait)
