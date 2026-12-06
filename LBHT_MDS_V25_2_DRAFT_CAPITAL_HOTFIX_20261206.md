# LBHT MDS V25.2 Draft-Capital Hotfix

Prepared 2026-12-06 against frontend V25.1 `5f8d65504269f8ac6e89ff7ece0d4581a82abf2f`, backend V25 `0fe56778eb2884727bde8855f020569f9b4d55f1`, and database revision `c6e8a0b2d4f6`. The exact backend-only release is owner-authorized and not yet performed.

## Root cause

The P28/BETA-09B2 recovery path treated the presence of any `draft_capital_assets` row as proof that a saved draft's durable inventory was complete. `ensure_session_draft_capital()` returned `EXISTING` after its first-row query and never compared the session against the authorized 448-asset artifact. A partially materialized session therefore remained partial forever.

The frontend correctly refuses legacy reference/generated string identifiers at the Trade Center execution boundary. When the durable response is partial or empty, the only executable rows left are the active `mock_draft_picks`; those rows are limited by the selected simulation round count. That produces the reported one-round/current-year-only behavior. The frontend is not authorized to fabricate missing ownership.

## Regression history and validation gap

- P28 established the governed 2027/2028 ownership artifact and durable trade assets.
- BETA-09B2 (`bf4c1169deb03f3056aa8b9469be2f29c066b1bb`) repaired saved sessions with **zero** capital rows.
- Its regression suite covered empty and fully materialized sessions, but not a session with one or more existing rows and missing authorized rows.
- V25 production acceptance used a first-round-for-first-round trade. It did not assert later-round or future-year availability in a one-round draft.
- V25.1 was frontend-only and did not change this path.

## Correction

The guarded reconciler now computes the exact eligible set for the session from the already-authorized artifact and adds only missing `asset_uid` rows under the existing session row lock and unique constraint. Existing rows are never updated. Consequently, traded ownership (`SESSION_TRADE`), conditional/restricted state, selections, source evidence, and durable transactions remain unchanged. If a durable ownership baseline already exists, baseline rows are added only for newly created capital assets; no baseline is fabricated for a session that lacks one.

The approved horizon remains 2027 plus 2028. Simulation selections remain authoritative for current-year rounds included in the mock; durable rows cover current-year rounds outside the simulation plus all eligible 2028 rounds. No draft order is extended.

## Before and after evidence

The new regression fixture creates a one-round saved draft, materializes its 405 eligible durable rows, preserves one row as an already traded asset, and deletes the other 404 to reproduce a partial session.

- Before V25.2: `ensure_session_draft_capital()` returned `EXISTING`; the endpoint returned one durable row.
- After V25.2: the endpoint returns 405 unique durable rows; the preserved row retains its receiving team and `SESSION_TRADE` status; `num_rounds` remains 1.

Authenticated preflight used the running Render service shell and read-only SQLAlchemy queries, avoiding the recovery endpoint entirely. The effective backend flag is `false`; schema revision is `c6e8a0b2d4f6`; draft 131 has 0 capital rows, 0 transactions, 32 ownership-baseline rows, `num_rounds=1`, and `variation_epoch=0`. No production row was modified.

Render's saved value is also `false`, contradicting V51's documented `true`. The event history records an environment update at 2026-12-05 01:06 ET immediately before the current rollback deployment, but it does not expose which key changed or why. The cause cannot be established from available evidence and is not speculated. The owner authorized restoring only this flag to `true` in coordination with the V25.2 deployment.

## Validation results

- `python -m unittest backend.tests.test_beta09b2_full_draft_capital -v`: **PASS, 8/8**.
- The round-independence test now covers all seven round-count configurations. It verifies all current-year rounds outside the simulation and all seven 2028 rounds, without changing scheduled selections or `num_rounds`.
- Existing coverage remains green for gated/idempotent recovery, traded ownership preservation, later-round execution, duplicate/stale rejection, restricted assets, durable restart restoration, and no fabricated baseline.
- Broadcast, Standard, Express, and Auto share this backend inventory endpoint; draft mode is not an input to materialization or reconciliation.
- Production-configured `npm run build`: **PASS**, Vite 6.3.5, 711 modules.
- Frontend source is unchanged, preserving the V25.1 Scouting correction and approved Trade Center layouts.

## Changed files

1. `backend/apps/draft_capital_materializer.py`
2. `backend/tests/test_beta09b2_full_draft_capital.py`
3. `LBHT_MDS_V25_2_DRAFT_CAPITAL_HOTFIX_20261206.md`
4. `LBHT_MDS_V25_2_HOTFIX_MANIFEST_20261206.txt`
5. `LBHT_MDS_MASTER_CONTINUITY_20261206-V52.md`

## Deployment procedure (owner authorized)

1. Re-run the focused 8-test suite and production build from the exact release commit; require a clean five-file manifest.
2. Commit and push the exact hotfix to `release/mds-beta09-private-beta`.
3. Confirm Render Auto-Deploy remains Off and the database is still at `c6e8a0b2d4f6`.
4. Preserve live backend deploy `dep-dc9qju5g1s2s73b4d3hg` as the application rollback target.
5. Manually deploy the exact backend commit. Do not deploy the frontend and do not run a migration.
6. Before opening a member draft, verify `/health` and authorization rejection behavior.
7. With an authenticated owner session, inspect draft 131's `/draft-capital` response before and after the first read. The first read may insert only missing authorized capital rows. Stop on any unexpected count, ownership change, duplicate, or error.
8. Complete desktop/mobile Trade Center acceptance for one-round and seven-round saved/new drafts, user/CPU teams, later-round/future/mixed packages, persistence, restart, and unchanged simulation length.

## Rollback procedure

If an application or acceptance gate fails, stop and report before rollback. With owner authorization, restore Render deploy `dep-dc9qju5g1s2s73b4d3hg`. The V25.1 frontend deployment remains unchanged.

Application rollback does **not** delete rows already reconciled by V25.2. Those rows are authorized durable ownership data and are intentionally preserved. Any proposal to remove them is a separate production database mutation requiring its own evidence, backup, and owner authorization.

