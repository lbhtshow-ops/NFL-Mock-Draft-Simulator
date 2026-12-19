# V25.7 release plan: server-made grades

Prepared 2026-12-18. **Nothing here has been run against production.**
- Every production step needs your approval, given for that stage.
- Each stage ends with a check before the next one starts.
- You can stop after any stage. Members notice nothing until stage D.

## What goes out

| | |
|---|---|
| Live today | V25.6.11, commit `4154f19` (branch `release/mds-beta09-private-beta`); database version `b7d41e9c2a60` |
| Adds | The V25.7 commits on `feat/fie-permitted-sources`, from `eef8416` to `81bb97c` (all local, not pushed) |
| Database | One additive migration, `c4e6a8f0b2d7`. It adds a `completed_at` column to drafts, four new tables and provenance columns on saved grades. Existing rows keep their values. |
| Backend | Records when a draft is completed, captures its grading inputs and runs the background grader. Capture and grading both stay off until you turn them on. |
| Frontend | The Results page reads the server's grade for drafts completed after activation; earlier drafts keep today's behaviour, with clear labels. Shared links show only a verified grade. |
| Not included | Model 2.3, Package D, C1–C3, team-needs scores, contributor/admin restyle |

## Before release day (local; I do these, no production access)

1. Cut a release candidate branch `release/v25.7-rc1` locally: the live release plus the V25.7 commits. Run every check on it: backend suites, V25.7 end to end, queue and migration, load test, Results, weekly, golden test and build.
2. Write a V25.7 backup script. The V25.6 one needs Docker, which isn't running on this machine, so the new one uses the PostgreSQL 17 tools already on D. It takes a fresh backup, restores it into a throwaway database on D, and passes only if every table's row count and the database version match. Backups go to `D:\LBHT\Backups\V25_7`.
3. Write a read-only comparison script for stage C. For every draft the server grades, it checks that the server's grade is identical to the grade the member's browser saved.
4. Write the release manifest: exact commands, expected output and the rollback for each step.

## Release day

Production database steps run from your PC. Paste DATABASE_URL at the hidden prompt, using the **direct port 5432** (migrations don't go through the 6543 pooler). I never see it.

### Stage A: new database, backend and frontend, with capture and grading off

| Step | Who | What | Check |
|---|---|---|---|
| A1 | You | Verified backup: `python docs/v257/release/v257_verified_backup.py --out D:/LBHT/Backups/V25_7` | `"verified": true`, database version `b7d41e9c2a60` |
| A2 | You | Migration: `python -m alembic upgrade c4e6a8f0b2d7` | Shows `Running upgrade b7d41e9c2a60 -> c4e6a8f0b2d7` and "protected from the Data API roles"; `python -m alembic current` shows `c4e6a8f0b2d7` |
| A3 | You | Render: check that `EVALUATION_SERVER_CAPTURE` and `EVALUATION_SERVER_GRADING` are **not set**. Then push the release candidate to the release branch so Render deploys the backend. | Render deploy live; `/health` OK |
| A4 | Me (read-only) and you | Open a draft, finish a test draft, open Results | Same as today: grade made in the browser and saved; completion time recorded |
| A5 | You | Vercel production deploy of the same commit | Site loads; Results page and a shared link work |

- **Between A2 and A3** the live V25.6 backend runs on the new database for a few minutes. That's safe and tested: its reads ignore the new columns, and its grade saves still work because the migration fills in the new version column for them.
- **After stage A** members see no difference.
- **Rollback for stage A:**
  1. Vercel: promote the previous deployment.
  2. Render: roll back to the `4154f19` deploy.
  3. The migration can stay, because V25.6 works on it (tested). If you want it removed too, run `python -m alembic downgrade b7d41e9c2a60`. That works only while no server grades exist, so it does before stage C.

### Stage B: capture on (a day or two)

| Step | Who | What | Check |
|---|---|---|---|
| B1 | You | Render env: `EVALUATION_SERVER_CAPTURE=on` (the service restarts) | Deploy live |
| B2 | Me (read-only), you run one SQL query I give you | Finished drafts are captured within seconds; jobs wait because grading is off | Capture rows DONE, jobs PENDING, no errors in the Render logs, memory normal |

- **What it does:** the server starts saving finished drafts for grading. Nothing changes for members.
- **Rollback:** remove the variable. Captured rows just stay unused.

### Stage C: grading on, still before activation (silent check)

| Step | Who | What | Check |
|---|---|---|---|
| C1 | You | Render env: `EVALUATION_SERVER_GRADING=on` | The worker grades the queued jobs; logs show no errors |
| C2 | You run the comparison script | Server grades compared with the grades members' browsers saved for the same drafts | **Identical for every draft.** Any difference: stop, grading off, I investigate. |
| C3 | You | Render → Metrics | Memory stays under about 75% of 512 MB while grading |

- **What it does:** server grades are stored but not shown yet. Before activation every draft follows today's rules, so members keep seeing their browser grade. This is the live proof that the server grades exactly like the browser.
- **Rollback:** `EVALUATION_SERVER_GRADING=off` pauses grading.

### Stage D: activation (members see server grades)

| Step | Who | What | Check |
|---|---|---|---|
| D1 | You | Supabase SQL editor: `INSERT INTO evaluation_activations (name, activated_by) VALUES ('V25.7', 'owner');` | One row |
| D2 | Me (read-only) and you | Finish a new test draft and open Results | "Your grade is being prepared", then the LBHT grade within seconds; an earlier draft keeps its saved grade with the earlier-draft label |

From here on:
- **Grading problems:** set `EVALUATION_SERVER_GRADING=off`. Grading pauses, members see "being prepared", and nothing is ever graded in the browser.
- **The frontend is fixed forward:** never roll it back to a version before V25.7. The old Results page would grade in the browser again (design §8.1).
- **The activation row is permanent:** it defines which drafts are graded by LBHT.

### Afterwards (separate approval)

- **Weekly grader rebuild:**
  - The weekly workflow change and the grader file check go to the main branch, because GitHub runs schedules and checks only from there.
  - Until then the weekly data update runs as today and the grader stays as released.
- **Model 2.3:** a separate release (design §10, step 7).

## Things to watch

- **Memory:**
  - Measured: about 117 MB at rest, plus about 80 MB while grading, against a 512 MB limit.
  - The earlier Render memory alert is still unexplained, so stage C watches memory directly.
- **Node:** Render provides v24.24.0. If the logs ever say Node wasn't found, set `LBHT_NODE_PATH=/home/render/systemnodewrappers/node`.
- **Database connections:** the grader uses at most one connection, outside the request limit. It works through the 6543 pooler (each step is a single transaction).
- **Speed on Render (half a CPU):**
  - The last pick isn't slowed down.
  - 50 drafts finished within 10 seconds are all graded about 8 seconds later.
  - Under heavy traffic, grading waits up to 5 seconds per draft so members' requests go first.

## What I need from you

1. Approval to do the four preparation steps above. They're local only.
2. On release day, approval for each stage in turn. Stage A covers the backup, migration and both deploys; then stage B, stage C and stage D.
