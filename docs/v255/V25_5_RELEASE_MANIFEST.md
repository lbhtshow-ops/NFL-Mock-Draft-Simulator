# LBHT MDS V25.5 Release Manifest and Runbook (2026-12-09)

**Authorization:** "LBHT MDS — V25.5 Production Release Authorization" (owner, 2026-12-09). Owner acceptance was recorded on 2026-12-09 ("Accepted"), followed by the owner's instruction "Start release".

## 1. Baseline (production before this release)

| Item | Value |
|---|---|
| Backend | Render, commit `851c1638635936628d33a0e1eb22ebf5725058fe`, deploy `dep-dccamdt9fdbs73fbqo90`, Auto-Deploy Off |
| Frontend | Vercel V25.3 `dpl_DkqEAajRZsupCjhW3vxaATKGWp3V` (rollback target V25.1 `dpl_AttQpaV7nFt9qnPdma9vQZLTEMy6`) |
| Release branch | `release/mds-beta09-private-beta` at `d021e79` (= `851c163` backend + docs; `backend/` and `alembic/` identical) |
| Database | revision `c6e8a0b2d4f6`; 445-row 2027 runtime inventory |
| Engine | `LBHT-DRAFT-EVALUATION-1.0.0` |
| Draft order | V57 dynamic snapshot (`LBHT_DRAFT_ORDER_SNAPSHOT_URL`, refresh 3600 s) |

Read-only check on 2026-12-09:
- `/health` healthy;
- `/draft-order/current` returns `FIE_DYNAMIC_NFL_DRAFT_ORDER` with data through 2026-12-07;
- `/mock_drafts/1/evaluation-snapshot` returns 404 (route not yet deployed);
- the frontend bundle is `index-DbWnaDb6.js`.

## 2. Scope (one commit on `release/mds-beta09-private-beta`)

**In scope**
- **Grading:** draft evaluation engine `LBHT-DRAFT-EVALUATION-2.2.0`.
  - Individual pick and class grading.
  - Team needs and positional value.
  - Trade and future draft capital evaluation.
  - The trade value chart is extracted to `MDSTradeValueChart.js`, with all 224 values identical.
  - The 1.0.0 engine is kept for historical grades.
- **Durable snapshots:** migration `e3a9c5d7f1b8` creates the `draft_evaluation_snapshots` table.
  - Writes are insert-only, owner-only and RLS-protected.
  - The server verifies every grade against its score, pick, player, team and engine version.
- **Draft Results:** desktop and mobile corrections, plus grade colors by letter band (A green, B light green, C amber, D orange, F red).
- **Prospects:** Package C adds Elijah Green (CB, Tulsa) and Jalyn Crawford (CB, Ole Miss). Owner-authorized; insert-only materializer; inventory goes from 445 to 447.
- **Draft-capital fix:** the draft-capital allow-list adds `e3a9c5d7f1b8`. Without it, draft creation fails after the migration; found in acceptance.
- **Settings fixes** (both pre-existing in production):
  - the draft-room speed menu now uses the shared speed list ("Very Fast" had shown as "Slow");
  - a chosen trade-offer preference is no longer reset by mode clicks.
- **Release tooling:**
  - the database tool knows `e3a9c5d7f1b8`;
  - `Invoke-V255PackageCProductionMaterialization.ps1`;
  - `Start-V255Acceptance.ps1`;
  - the calibration and regression scripts and the docs.

**Not in scope**
- C1, C2, C3.
- Package D (migration `d7f1b3c5e9a2` stays after `e3a9c5d7f1b8`).
- New FIE intelligence delivery.
- Changes to statistics, measurements, scouting content or the withheld CFBD snapshot (identical to `d021e79`).
- Draft order logic.

## 3. Verification before release

| Check | Result |
|---|---|
| Grading calibration (`runV255GradingCalibration.mjs`) | 35/35 |
| Candidate regression (`runV254CandidateRegression.mjs`) | 12/12 |
| BETA-13 checks / BETA-12 checks | 61/61, 18/18 |
| Snapshot rehearsal incl. 10 forgery refusals | 23/23 |
| Draft-capital unit tests at `e3a9c5d7f1b8` and the old revision | 8/8, 8/8 |
| Database tool c6e8 → e3a9 (inspect, backup, rehearse, wrong phrase, migrate, re-run) and self-test | PASS, 25/25 |
| Owner acceptance on a copy of the 2026-12-05 production backup | Accepted 2026-12-09 |
| Intermediate state: new backend on a `c6e8` database with Package C | Drafts create (405 capital assets). The snapshot read fails until migration, as designed. |
| `vite build` | PASS |

The manifest of file SHA-256 values is `MANIFEST_V25_5_20261209.txt` in this folder.

## 4. Release order: why it is this way round

The backend now in production accepts only the database revisions it knows, and refuses to create drafts at `e3a9c5d7f1b8`. The new backend refuses to create drafts until the two Package C prospects exist. So the order is:

1. Back up.
2. Rehearse.
3. Add the prospects. The old backend ignores the extra rows.
4. Deploy the backend. It works at `c6e8a0b2d4f6`; only the new, not-yet-called snapshot route waits for the table.
5. Migrate.
6. Deploy the frontend. The first client of the snapshot route arrives last.

No step leaves production unable to create drafts.

## 5. Runbook

Run every PowerShell command from a normal PowerShell window. Paths are absolute. `<C>` is the release commit recorded in §6.

| # | Who | Step | Irreversible? |
|---|---|---|---|
| G1 | Owner | Inspect + Backup (read-only) | No |
| G2 | Owner | Rehearse on a local restore of that backup | No |
| G3 | Owner | Package C: Inspect, then Activate (typed confirmation) | **Yes** (insert-only; rollback = restore) |
| G4 | Owner | Render: deploy commit `<C>` | Reversible (redeploy `851c163`) |
| G5 | Owner | Migrate `c6e8a0b2d4f6 → e3a9c5d7f1b8` (typed confirmation) | **Yes** (rollback = downgrade/restore) |
| G6 | Owner | Vercel: guarded deploy of `<C>` (typed confirmation) | Reversible (promote V25.3) |
| G7 | Claude + owner | Production verification at https://draft.lbhtshow.com | No |

The commands for each gate are given in the conversation at that gate.

## 6. Release record (filled in during the release)

| Item | Value |
|---|---|
| Release commit `<C>` | `925e76b884e08076b0d16683617e475069076d46`, pushed to `origin/release/mds-beta09-private-beta` (verified by ls-remote) |
| Backup file / SHA-256 | `mds-production-c6e8a0b2d4f6-20261209-090458.dump` / `0F118F47C1C04D3A4AAC71A8394E76AC3030F25FC5D05212182B4BCA95CE21DF` (manifest revision `c6e8a0b2d4f6`, hash re-verified). G1 Inspect PASS; G2 Rehearse PASS on `lbht_prod_rehearsal_20261209090602`: 14 release tables, protected content unchanged, 1,422 outside-scope catalog entries matched, 101 restore messages all Supabase-specific skips |
| Package C evidence | G3 PASS: 446 → 448, inserted 2, package refs present 2, protected fingerprints and security boundary unchanged, canonical FIE unchanged. `D:\LBHT\MDS Production Backups\V255-packagec-20261209-091031\activate.json` (re-read and confirmed) |
| Render deploy ID | G4: commit `925e76b`, Live; initiated 2026-12-09 09:12:49 EST, 48.7 s (deploy ID to be recorded). Verified read-only: `/health` 200; 32 teams; V57 order through Week 13 (LAC, MIA, TEN, IND→NYJ, NO; data through 2026-12-07); snapshot GET/POST 401 (previously 404); draft bootstrap READY; 448 rows / 447 runtime prospects incl. Elijah Green and Jalyn Crawford; Carter Smith the 1 known-ineligible exclusion |
| DB revision after G5 | `e3a9c5d7f1b8` (owner Migrate PASS): `draft_evaluation_snapshots` created; protected contents unchanged; 1,547 outside-scope catalog entries unchanged; 14 release tables; 21 MDS tables closed to Data API roles; 161 drafts and 11,742 selections preserved. Post-G5 read-back: V57 order unchanged (2027-2026-12-07, Through Week 13) |
| Vercel deployment ID | `dpl_B33E4zNNxDAQLGFvGtTWhsJ5xBeQ` (READY, target production, meta lbhtCommit `925e76b`, lbhtManifest V25.5, created 2026-12-09 09:20:12 EST); URL `lbht-qfbnofesr-lbhtshow-ops-projects.vercel.app`; aliases draft.lbhtshow.com, lbht-mds.vercel.app, lbht-mds-lbhtshow-ops-projects.vercel.app. Evidence `D:\LBHT\MDS Production Backups\R9C-vercel-20261209-091951` |
| Production verification | **Automated G7 PASS** (Claude, 2026-12-09): the custom domain serves entry `index-D-hQO3DI.js` (V25.3 was `index-DbWnaDb6.js`). Compiled-bundle gate over all 40 chunks: `lbht-mds-api.onrender.com` present, `-5q81` absent, sign-in project URL present, no `service_role`; the only `sb_secret_` match is the Supabase client's key-type check `startsWith("sb_secret_")`, with no key value. V25.5 markers present: engine 2.2.0, legacy 1.0.0, `evaluation-snapshot`, `data-grade-tone`, Very Fast 100 ms, Elijah Green, Jalyn Crawford. Fixture preview route absent. Homepage: 32 teams, Through Week 13, four speeds, three offer settings, no console errors. Contributor reports read 200. Frontend intelligence data unchanged (only a diagnostics script differs from `d021e79`). **Owner signed-in G7:** `V25_5_PRODUCTION_ACCEPTANCE.md`, pending |

## 7. Player counts

Production holds **446** 2027 player rows: **445** runtime-eligible prospects plus **1** retained ineligible record. That record is Carter Smith (QB, Indiana), ref `app-prospect:2027:carter-smith:source-315`. It is listed in `known_ineligible_application_refs`, so it is kept for historical drafts and excluded from the draft pool. After G3 the counts are **448** rows and **447** runtime prospects.

## 8. Rollback (preserves all new user activity; restoring a backup is the last resort)

| State reached | Rollback |
|---|---|
| G3 only | None needed. The current backend ignores the two rows. |
| G4 (backend 925e76b, DB `c6e8a0b2d4f6`) | Render: redeploy `851c1638635936628d33a0e1eb22ebf5725058fe`. Compatible with `c6e8a0b2d4f6` and the extra rows. |
| G5 (DB `e3a9c5d7f1b8`) with backend 925e76b | Keep the backend. If the backend itself must go back, **first** run `alembic downgrade c6e8a0b2d4f6` from the release tree, then redeploy `851c163`. The old backend refuses draft creation at `e3a9c5d7f1b8`. The downgrade drops only `draft_evaluation_snapshots`: drafts, accounts, picks, trades and grades in browsers are untouched, and Results recompute. |
| G6 (frontend) | Vercel: promote V25.3 `dpl_DkqEAajRZsupCjhW3vxaATKGWp3V`. It works with the new backend, because it never calls the snapshot route. |
| Data corruption only | Restore `mds-production-c6e8a0b2d4f6-20261209-090458.dump`. This loses activity after 2026-12-09 09:04 local. |
