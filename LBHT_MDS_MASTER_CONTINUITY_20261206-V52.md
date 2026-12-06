# LBHT MDS Master Continuity — V52

Generated 2026-12-06. Supersedes V51. V39–V51 remain authoritative for history not restated here. **V25.2 is authorized for backend-only release and is not yet deployed. BETA-14 was not started.**

## Unchanged production state

| Item | Value |
|---|---|
| Frontend | V25.1 `5f8d65504269f8ac6e89ff7ece0d4581a82abf2f`; Vercel `dpl_AttQpaV7nFt9qnPdma9vQZLTEMy6` |
| Backend | V25 `0fe56778eb2884727bde8855f020569f9b4d55f1`; Render `dep-dc9qju5g1s2s73b4d3hg`; Auto-Deploy Off |
| Database | `c6e8a0b2d4f6`; no V25.2 mutation performed |
| Draft-capital authorization | Saved and effective Render value found `false`; owner-authorized correction to `true` must be coordinated with the V25.2 deploy |
| CFBD | Withheld; no activity |

## V25.2 critical draft-capital regression

Production was reported to expose only current-year picks within the selected simulation length. The shared frontend execution boundary accepts active numeric selection IDs and durable `capital:<asset_uid>` IDs; it intentionally rejects generated/reference fallback IDs so the browser cannot fabricate ownership.

The backend recovery defect is in `ensure_session_draft_capital()`: any existing capital row caused an immediate `EXISTING` result, so a partial session was never reconciled with the authorized P28 ownership artifact. BETA-09B2 covered zero-row backfill but omitted partial sessions. V25 smoke used only current first-round selections and therefore did not detect the missing later/future inventory.

V25.2 changes the guarded recovery to insert only missing eligible artifact rows. It never overwrites existing ownership or state, never expands the 2027/2028 horizon, never extends the simulated draft order, and adds ownership-baseline rows only when a baseline already exists.

## Prepared gates

- Focused durable-capital regression: PASS 8/8.
- All seven simulation round counts: PASS.
- Partial one-round fixture: 1 durable row before reconciliation; 405 unique rows afterward; pre-existing traded owner/status preserved; simulation length unchanged.
- Restrictions, stale/double-spend protection, persistence, and atomic restart coverage: PASS.
- Production-configured frontend build: PASS, 711 modules.
- Production `/health`: healthy; existing build marker unchanged.
- Authenticated LBHT and Render sessions: established.
- Render Auto-Deploy: Off. Rollback target: `dep-dc9qju5g1s2s73b4d3hg` at backend commit `0fe56778eb2884727bde8855f020569f9b4d55f1`.
- Configuration discrepancy: Render's saved value and the effective running backend both report `LBHT_P28_DRAFT_CAPITAL_SEED_AUTHORIZED=false`. Render events record an environment update at 2026-12-05 01:06 ET followed by deploy `dep-dc9qju5g1s2s73b4d3hg`, but available history does not identify the changed key or reason. No cause is asserted.
- Non-mutating production preflight through the running Render instance: schema `c6e8a0b2d4f6`; draft 131 has 0 capital rows, 0 transactions, 32 ownership-baseline rows, `num_rounds=1`, and `variation_epoch=0`. No application endpoint or database write was used.

## Release state and authorization boundary

The prepared scope is five files listed in `LBHT_MDS_V25_2_HOTFIX_MANIFEST_20261206.txt`. This is a backend-only application hotfix with no migration and no frontend deployment. On an authorized deployment, the first read of an incomplete session may durably insert only its missing governed capital rows. Application rollback preserves those authorized rows.

Owner authorization is recorded for the exact five-file commit, push, the single configuration correction to `true`, backend-only deployment, and targeted production acceptance. Stop on any failed mandatory gate or additional unauthorized configuration discrepancy.

