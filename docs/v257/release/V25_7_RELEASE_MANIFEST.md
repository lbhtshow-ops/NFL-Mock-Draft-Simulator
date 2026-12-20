# V25.7 release manifest

This goes with [V25_7_RELEASE_PLAN.md](../V25_7_RELEASE_PLAN.md).
- **Nothing here has been run against production.**
- Each stage needs your approval before it starts.
- Rehearsed end to end on a local copy of real test data (`backend/tests/test_v257_release_rehearsal.py`, 16/16): backup, migration, comparison.

## What is released

| | |
|---|---|
| Release candidate | Local branch `release/v25.7-rc1`. Its tip commit is confirmed with you before step A4. It contains the live release `4154f19`, so pushing it to `release/mds-beta09-private-beta` is a plain fast-forward. |
| Database | `b7d41e9c2a60` → `c4e6a8f0b2d7` (additive) |
| Render env, new | `EVALUATION_SERVER_CAPTURE`, `EVALUATION_SERVER_GRADING`. Both stay unset until stages B and C. |
| Not released | Model 2.3, Package D, C1–C3, team-needs scores |

## Setup on your PC (each time you open PowerShell for a database step)

```powershell
cd C:\Users\zeyga\NFL-Mock-Draft-Simulator-main\MDS-fie
```

```powershell
$py = "C:\Users\zeyga\NFL-Mock-Draft-Simulator-main\NFL-Mock-Draft-Simulator-main\venv\Scripts\python.exe"
```

The backup and comparison scripts ask for the database address at a hidden prompt. Use the **direct** connection string (port **5432**), not the pooler (6543). The migration reads it from `DATABASE_URL`; set it hidden like this:

```powershell
$s = Read-Host "Production DATABASE_URL (port 5432)" -AsSecureString; $env:DATABASE_URL = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)); Remove-Variable s; Remove-Item Env:LBHT_LOCAL_DATABASE_MODE -ErrorAction SilentlyContinue
```

Afterwards clear it:

```powershell
Remove-Item Env:DATABASE_URL
```

## Stage A: database, backend and website (capture and grading off)

| # | Who | Action | Expected |
|---|---|---|---|
| A1 | You | `& $py docs/v257/release/v257_verified_backup.py --out D:/LBHT/Backups/V25_7` | `"verified": true`, `"productionRevision": "b7d41e9c2a60"`, then "Backup verified". If it says members changed data while it ran, run it again. |
| A2 | You | `& $py -m alembic upgrade c4e6a8f0b2d7`, then `& $py -m alembic current` | `Running upgrade b7d41e9c2a60 -> c4e6a8f0b2d7`, "protected from the Data API roles", and then `c4e6a8f0b2d7 (head)` |
| A3 | You | Render → `lbht-mds-api` → Environment: make sure `EVALUATION_SERVER_CAPTURE` and `EVALUATION_SERVER_GRADING` are **not** there | Neither is listed |
| A4 | Me, on your go-ahead | Push `release/v25.7-rc1` to `release/mds-beta09-private-beta` (fast-forward, never forced) | Render does not deploy on its own: you click Manual Deploy → Deploy latest commit. Wait until it shows Live. |
| A5 | Me, on your go-ahead | Vercel is not connected to Git: fast-forward the `MDS-release-beta09` copy, then run `frontend/scripts/Invoke-LbhtVercelFrontendRelease.ps1` (`-Mode Verify`, then `-Mode Deploy` with `-ConfirmationPhrase "DEPLOY lbht-mds <7 chars> TO PRODUCTION"`), then complete the compiled-bundle gate on draft.lbhtshow.com | All gates pass; exit 3 means only the bundle gate is left, and it is checked on the live domain |
| A6 | You and me | Finish a test draft, open Results, open its shared link | Same as today: the grade appears and is saved. A shared link shows "Shared results" without a grade, or the verified grade once one exists. |

Notes:
- **A2 to A4:** the V25.6 backend keeps running on the new database. That's safe and tested: its saves still work.
- **If the website goes live before the backend:** a Results page opened in those few minutes says the grade couldn't load and offers Retry. Nothing is graded wrongly or lost.

**Roll back stage A:**
1. Vercel → Deployments → the previous production deployment → **Promote to Production**.
2. Render → Deploys → the `4154f19` deploy → **Rollback to this deploy**.
3. The database can stay at `c4e6a8f0b2d7`, because V25.6 works on it. To remove it too, run `& $py -m alembic downgrade b7d41e9c2a60`. That works only while no server grades exist, so it does until stage C.

## Stage B: capture on (a day or two)

| # | Who | Action | Expected |
|---|---|---|---|
| B1 | You | Render → Environment → add `EVALUATION_SERVER_CAPTURE` = `on` → Save (the service restarts) | Deploy live |
| B2 | You | After a few drafts are finished: `& $py docs/v257/release/v257_compare_grades.py` | "Capture requests: DONE n" (maybe SUPERSEDED for restarted drafts); "ORIGINAL PENDING: n"; no FAILED, no error codes |
| B3 | You | Render → Logs: search `EVALUATION_CAPTURE` | Nothing |

**Roll back stage B:** delete the variable. What was captured stays, unused.

## Stage C: grading on, before activation (silent check)

| # | Who | Action | Expected |
|---|---|---|---|
| C1 | You | Render → Environment → add `EVALUATION_SERVER_GRADING` = `on` → Save | Deploy live; the queued jobs are graded within minutes |
| C2 | You | `& $py docs/v257/release/v257_compare_grades.py` (again after a day of use) | "different: 0", "Every compared grade is identical.", jobs READY. If anything differs, it says so and exits with an error: go to the rollback. |
| C3 | You | Render → Metrics → Memory, during and after grading | Under about 384 MB (75% of 512 MB) |
| C4 | You | Render → Logs: search `Grading job` and `Node.js was not found` | Nothing. If Node is not found, add `LBHT_NODE_PATH` = `/home/render/systemnodewrappers/node`. |

**Roll back stage C:** set `EVALUATION_SERVER_GRADING` to `off`. Grading pauses; members are unaffected, because nothing is shown before activation.

## Stage D: activation

| # | Who | Action | Expected |
|---|---|---|---|
| D1 | You | Supabase → SQL editor: `INSERT INTO evaluation_activations (name, activated_by) VALUES ('V25.7', 'owner');` | 1 row |
| D2 | You and me | Finish a new test draft and open Results; open an older draft's Results | New draft: "being prepared", then the LBHT grade within seconds. Older draft: its saved grade, with the earlier-draft label. |

**After D1:**
- Grading problems: set `EVALUATION_SERVER_GRADING=off`. Grading pauses and members see "being prepared".
- Never promote a Vercel deployment older than V25.7.
- Never delete the activation row.

## Release day record (2026-12-18/19)

- **A1:** backup verified. 28 tables, 122,180 rows, `D:\LBHT\Backups\V25_7\mds-production-20261219T031746Z.dump`, SHA-256 `0f84f224…`.
- **A2:** migration `b7d41e9c2a60 -> c4e6a8f0b2d7` applied, and the tables are protected.
- **Incident:** new 2027 drafts were refused after A2.
  - Cause: the draft-capital start checks the database version against an approved list, and the new version wasn't on it.
  - Fixed forward with `374c7d8`, which adds it to the list; deployed and confirmed.
  - Lesson: test with draft-capital seeding on, as production has it.
- **A4:** pushed `4154f19..4d5f556..374c7d8`; Render manual deploy of `374c7d8` is live.
- **A5:** Vercel deployment of `374c7d8`: every gate passed, and the bundle gate was completed on the live domain.

## Website update `fcccd71` (2026-12-19, website only; no backend or database change)

- Contents: image uploads work (scouting logo and avatar routes allowed) with clearer upload errors; no "Trade saved" pop-up; Contributor Scouting Reports restyled; team needs from play quality, line play, injuries, honors and per-lineman signals; Good Fits shows the specific need reason; the weekly data workflow rebuilds team needs. Grading is unaffected (grading team-needs table 32/32).
- Pushed `374c7d8..fcccd71` to `release/mds-beta09-private-beta`. No Render deploy needed.
- Vercel: verify passed, deployed with every gate passing; bundle gate completed on the live domain (backend host present, no `5q81`, sign-in project as expected, the one `sb_secret_` match is the Supabase library's key-type check, new reasons and upload messages present, "Trade saved" absent). Homepage loads with no console errors.
- Evidence: `D:\LBHT\MDS Production Backups\R9C-vercel-20261219-150953`.

## Consensus update `a0d2262` (2026-12-19, website and server grader file)

- Contents: consensus board rebuilt from the 13 tracked public boards saved 2026-12-19 by the weekly prospect refresh. Grading reads the consensus, so the server grader was rebuilt with it: `evaluator-2.2.0-d9a5efcc88f9` (golden test 32/32; team-needs table 32/32). With the old grader the golden test failed 32/32, which is why both went together. Server grading stays off.
- Pushed `fcccd71..a0d2262`. Render manual deploy of `a0d2262` by the owner, then Vercel: every gate passed; bundle gate on the live domain (backend host, no `5q81`, expected sign-in project, benign `sb_secret_` key-type check, new consensus values present). Homepage loads with no console errors.
- Evidence: `D:\LBHT\MDS Production Backups\R9C-vercel-20261219-225656`.

## Rehearsal record (release candidate, 2026-12-18)

| Check | Result |
|---|---|
| Release rehearsal (backup, migration on real data, comparison) | 16/16 |
| Queue and migration (includes "V25.6 backend saves after the migration" and the downgrade) | 31/31 |
| End to end (capture, worker, reads, restart, shared links, current-model request) | 51/51, three runs in a row |
| Load test (50 drafts within 10 s) | 14/14; capture adds nothing measurable; memory 38% of 512 MB |
| Request gate | 24/24 |
| Results page | 38/38 |
| Weekly grader rebuild | 14/14 |
| Grader files (nothing edited or deleted since `4154f19`) | pass |
| Team needs equal the browser (32 teams); golden test (32 drafts graded identically) | pass |
| Website build | pass |
| Backend suites | unchanged from the live release |
| Website suites | same as the live release, except BETA-07E 75/82 vs 76/82 on the live copy. That difference comes from the live copy's file line endings, with no code change; it was known before V25.7. |
