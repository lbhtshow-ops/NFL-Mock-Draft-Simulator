"""V25.7 durable grading job queue (docs/v257/V25_7_FINAL_DESIGN.md sections 5.2 and 5.3).

Jobs live in PostgreSQL on draft_evaluation_inputs, so a restart, deployment or crash loses nothing:
- claim_next_job takes one job with FOR UPDATE SKIP LOCKED: the oldest PENDING job that is due, or a RUNNING job whose
  lease expired. Two server instances can never hold the same job.
- complete_job stores the SERVER_VERIFIED grade (insert, or nothing if one already exists) and marks the job READY in
  one transaction, and only while this worker still holds the lease.
- fail_job stores nothing, records an error code and schedules a retry after 1, 5, 30 and 120 minutes; after 5 failed
  attempts the job is FAILED.
Only the worker calls these; no HTTP route creates SERVER_VERIFIED grades.
"""
import hashlib
import json
from datetime import datetime, timedelta, timezone

from sqlalchemy import text
from sqlalchemy.orm import Session

LEASE_SECONDS = 60
RETRY_MINUTES = (1, 5, 30, 120)
MAX_ATTEMPTS = 5
SERVER_VERIFIED = "SERVER_VERIFIED"
CURRENT_MODEL_REQUEST = "CURRENT_MODEL_REQUEST"
ERROR_CODE_MAX = 60


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _sha(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def claim_next_job(db: Session, worker_id: str, now: datetime | None = None):
    """Lease one due job to worker_id and return its row (id, kind, attempts, ...), or None. Commits the claim."""
    now = now or _now()
    row = db.execute(text(
        """
        SELECT id FROM draft_evaluation_inputs
        WHERE (job_state = 'PENDING' AND next_attempt_at <= :now)
           OR (job_state = 'RUNNING' AND lease_expires_at < :now)
        ORDER BY next_attempt_at, id
        LIMIT 1
        FOR UPDATE SKIP LOCKED
        """
    ), {"now": now}).first()
    if row is None:
        db.rollback()
        return None
    claimed = db.execute(text(
        """
        UPDATE draft_evaluation_inputs
        SET job_state = 'RUNNING', lease_owner = :worker, lease_expires_at = :expires
        WHERE id = :id
        RETURNING id, mock_draft_id, job_kind, methodology_version, attempts, evaluator_sha256, inventory_sha256,
                  identity_sha256, selection_fingerprint_sha256, trade_inputs_sha256, team_context_version
        """
    ), {"worker": worker_id, "expires": now + timedelta(seconds=LEASE_SECONDS), "id": row.id}).first()
    db.commit()
    return claimed


def load_job_inputs(db: Session, job_id: int):
    """The captured draft record (gzip JSON bytes) and inventory set (gzip JSON bytes) for a claimed job."""
    return db.execute(text(
        """
        SELECT i.record_gzip, i.record_sha256, s.rows_gzip, s.sha256 AS inventory_sha256
        FROM draft_evaluation_inputs i JOIN evaluation_inventory_sets s ON s.sha256 = i.inventory_sha256
        WHERE i.id = :id
        """
    ), {"id": job_id}).first()


def complete_job(db: Session, job, worker_id: str, evaluation_version: str, evaluations: list, now: datetime | None = None) -> bool:
    """Store the grade and mark the job READY atomically. False (nothing stored) if the lease was lost."""
    now = now or _now()
    body = json.dumps(evaluations, separators=(",", ":"), sort_keys=True)
    provenance = SERVER_VERIFIED if job.job_kind == "ORIGINAL" else CURRENT_MODEL_REQUEST
    held = db.execute(text(
        """
        UPDATE draft_evaluation_inputs
        SET job_state = 'READY', finished_at = :now, lease_owner = NULL, lease_expires_at = NULL, last_error_code = NULL
        WHERE id = :id AND job_state = 'RUNNING' AND lease_owner = :worker
        """
    ), {"now": now, "id": job.id, "worker": worker_id}).rowcount
    if held != 1:
        db.rollback()
        return False
    conflict = (
        "(mock_draft_id, selection_fingerprint_sha256, trade_inputs_sha256, methodology_version) WHERE provenance = 'CURRENT_MODEL_REQUEST'"
        if provenance == CURRENT_MODEL_REQUEST else
        "(mock_draft_id, selection_fingerprint_sha256, trade_inputs_sha256) WHERE provenance = 'SERVER_VERIFIED'"
    )
    db.execute(text(
        f"""
        INSERT INTO draft_evaluation_snapshots
          (mock_draft_id, evaluation_version, selection_fingerprint_sha256, trade_inputs_sha256, payload_json,
           payload_sha256, created_by, created_at, provenance, methodology_version, evaluator_sha256, inputs_id,
           team_context_version)
        VALUES (:draft, :version, :selection, :trades, :body, :body_sha, 'server-grader', :now, :provenance,
                :methodology, :evaluator, :inputs, :team_context)
        ON CONFLICT {conflict} DO NOTHING
        """
    ), {
        "draft": job.mock_draft_id, "version": evaluation_version, "selection": job.selection_fingerprint_sha256,
        "trades": job.trade_inputs_sha256, "body": body, "body_sha": _sha(body), "now": now, "provenance": provenance,
        "methodology": job.methodology_version, "evaluator": job.evaluator_sha256, "inputs": job.id,
        "team_context": job.team_context_version,
    })
    db.commit()
    return True


def fail_job(db: Session, job, worker_id: str, error_code: str, now: datetime | None = None) -> str | None:
    """Record a failed attempt (nothing stored). Returns the new state, or None if the lease was lost."""
    now = now or _now()
    attempts = int(job.attempts) + 1
    final = attempts >= MAX_ATTEMPTS
    delay = timedelta(minutes=RETRY_MINUTES[min(attempts, len(RETRY_MINUTES)) - 1])
    state = "FAILED" if final else "PENDING"
    held = db.execute(text(
        """
        UPDATE draft_evaluation_inputs
        SET job_state = :state, attempts = :attempts, next_attempt_at = :next, last_error_code = :code,
            lease_owner = NULL, lease_expires_at = NULL, finished_at = CASE WHEN :final THEN CAST(:now AS timestamptz) END
        WHERE id = :id AND job_state = 'RUNNING' AND lease_owner = :worker
        """
    ), {"state": state, "attempts": attempts, "next": now + delay, "code": str(error_code)[:ERROR_CODE_MAX],
        "final": final, "now": now, "id": job.id, "worker": worker_id}).rowcount
    db.commit()
    return state if held == 1 else None


def retry_failed_jobs(db: Session, mock_draft_id: int | None = None, now: datetime | None = None) -> int:
    """Owner maintenance: put FAILED jobs back in the queue (attempts reset). Stores no grade.

    Due times use the application's clock, like capture, claim and fail (never the database's now()), so a
    retried job is due at once even when the two clocks differ slightly."""
    result = db.execute(text(
        """
        UPDATE draft_evaluation_inputs SET job_state = 'PENDING', attempts = 0, next_attempt_at = :now, finished_at = NULL
        WHERE job_state = 'FAILED' AND (CAST(:draft AS integer) IS NULL OR mock_draft_id = :draft)
        """
    ), {"draft": mock_draft_id, "now": now or _now()})
    db.commit()
    return result.rowcount


def job_status(db: Session, mock_draft_id: int, identity_sha256: str) -> str | None:
    """State of the ORIGINAL grading job for a draft identity (for the Results page), or None if none exists."""
    return db.execute(text(
        "SELECT job_state FROM draft_evaluation_inputs WHERE mock_draft_id = :d AND identity_sha256 = :i AND job_kind = 'ORIGINAL'"
    ), {"d": mock_draft_id, "i": identity_sha256}).scalar()
