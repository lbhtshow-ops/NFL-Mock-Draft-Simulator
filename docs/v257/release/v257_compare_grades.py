"""V25.7 release stage C: prove the server grades exactly like members' browsers. READ-ONLY. Owner runs it.

Before activation every draft follows the earlier-draft rules, so the member's browser still grades the draft and
saves that grade (MEMBER_BROWSER_ORIGINAL) while the server grades the same draft in the background
(SERVER_VERIFIED). For every draft that has both, for the same picks and trades, this compares the two grades value
for value.

Prints:
- server grades, and how many have a browser grade to compare with;
- identical / different (for a difference: the draft id and the first field that differs, nothing else);
- the capture and grading queue by state, with error codes.
Exit code 0 only if no grade differs. Nothing is written: the session is read-only.

    python docs/v257/release/v257_compare_grades.py

Either the direct connection (5432) or the pooler (6543) works. Rehearsal only: the URL may be piped on standard input.
"""
import getpass
import json
import sys

import psycopg2


def first_difference(a, b, path="evaluations"):
    if type(a) is not type(b):
        return path
    if isinstance(a, dict):
        for key in sorted(set(a) | set(b)):
            if key not in a or key not in b:
                return f"{path}.{key}"
            found = first_difference(a[key], b[key], f"{path}.{key}")
            if found:
                return found
        return None
    if isinstance(a, list):
        if len(a) != len(b):
            return f"{path} (length {len(a)} vs {len(b)})"
        for index, (x, y) in enumerate(zip(a, b)):
            found = first_difference(x, y, f"{path}[{index}]")
            if found:
                return found
        return None
    return None if a == b else path


def main():
    url = (getpass.getpass("Production DATABASE_URL (hidden): ") if sys.stdin.isatty() else sys.stdin.readline()).strip()
    url = url.replace("postgresql+psycopg2://", "postgresql://", 1)
    try:
        conn = psycopg2.connect(url, connect_timeout=20)
    except psycopg2.Error:
        raise SystemExit("Could not connect (details withheld in case they contain the connection string).")
    del url
    conn.set_session(readonly=True)
    with conn, conn.cursor() as cur:
        cur.execute("SELECT version_num FROM alembic_version")
        revision = cur.fetchone()[0]
        cur.execute(
            """
            SELECT s.mock_draft_id, s.evaluation_version, s.payload_json, b.evaluation_version, b.payload_json
            FROM draft_evaluation_snapshots s
            LEFT JOIN draft_evaluation_snapshots b
              ON b.provenance = 'MEMBER_BROWSER_ORIGINAL' AND b.mock_draft_id = s.mock_draft_id
             AND b.selection_fingerprint_sha256 = s.selection_fingerprint_sha256 AND b.trade_inputs_sha256 = s.trade_inputs_sha256
            WHERE s.provenance = 'SERVER_VERIFIED'
            ORDER BY s.mock_draft_id
            """
        )
        rows = cur.fetchall()
        cur.execute("SELECT state, count(*) FROM evaluation_capture_requests GROUP BY state ORDER BY state")
        captures = dict(cur.fetchall())
        cur.execute("SELECT job_kind, job_state, coalesce(last_error_code, ''), count(*) FROM draft_evaluation_inputs GROUP BY 1, 2, 3 ORDER BY 1, 2, 3")
        jobs = cur.fetchall()
    conn.close()

    compared, identical, different, server_only = 0, 0, [], 0
    for draft_id, server_version, server_body, browser_version, browser_body in rows:
        if browser_body is None:
            server_only += 1
            continue
        compared += 1
        if server_version != browser_version:
            different.append((draft_id, f"version {server_version} vs {browser_version}"))
            continue
        where = first_difference(json.loads(server_body), json.loads(browser_body))
        if where:
            different.append((draft_id, where))
        else:
            identical += 1

    print(f"Database revision: {revision}")
    print(f"Server grades: {len(rows)}")
    print(f"  with a browser grade for the same picks and trades: {compared}")
    print(f"    identical: {identical}")
    print(f"    different: {len(different)}")
    for draft_id, where in different[:20]:
        print(f"      draft {draft_id}: first difference at {where}")
    print(f"  without a browser grade yet (the member has not opened Results): {server_only}")
    print("Capture requests: " + (", ".join(f"{state} {count}" for state, count in captures.items()) or "none"))
    print("Grading jobs:")
    for kind, state, code, count in jobs:
        print(f"  {kind} {state}{f' ({code})' if code else ''}: {count}")
    if not jobs:
        print("  none")
    if different:
        sys.exit("DIFFERENCES FOUND: set EVALUATION_SERVER_GRADING=off and do not activate.")
    if compared == 0:
        print("Nothing to compare yet: finish a few drafts and open their Results pages, then run this again.")
    else:
        print("Every compared grade is identical.")


if __name__ == "__main__":
    main()
