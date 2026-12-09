# LBHT MDS — Critical Weekly Draft Order Refresh Correction

Date: 2026-12-08 (America/New_York)  
Baseline: `156118dda1ac1e7c4ff74f1881ee33b2012deeb8`  
Isolated branch: `codex/v25.4-draft-order`  
Status: release candidate only; not committed, pushed, activated or deployed

## Root cause

The December 8 update could not reach production for four independently verified reasons:

1. GitHub's default branch is `fid-persistence-v1.0.1`, but it contains no `draft-order-weekly-refresh.yml`. `gh workflow list` does not list it and the workflow-history request returns 404. The workflow had never been registered on GitHub.
2. The production refresh script imports `frontend/src/engines/draftOrder/DynamicNFLDraftOrderService.js`, but that referenced engine is absent from commit `156118d`. A run would fail before acquisition with `ERR_MODULE_NOT_FOUND`.
3. Production `GET /draft-order/current` reports `provenance.remoteConfigured=false`, `source=BUNDLED`, `fetchedAt=null`, and a one-hour cache setting. Render therefore has no effective `LBHT_DRAFT_ORDER_SNAPSHOT_URL`.
4. The intended raw default-branch snapshot URL currently returns 404 because the JSON and workflow are not on the default branch.

The last successful acquisition represented games through 2026-11-30 (Week 12). The last canonical generation/publication time in the bundled artifact is `2026-12-04T01:21:52.061Z`. Production currently consumes snapshot `2027-2026-11-30` from its bundle.

The homepage and backend do not consume different live snapshots today: the homepage requests `GET /draft-order/current`, and new drafts resolve through the same backend cache. Both currently receive the bundled Week 12 artifact. The homepage can briefly or during backend failure display its bundled fallback; that is intentional last-known-good behavior, not a newer canonical override. Routine remote publication cannot work until the Render URL is configured.

## Correction

- Added the missing canonical draft-order engine already referenced by the generator.
- Added the single weekly workflow on the default-branch path.
- Scheduled two UTC triggers with an `America/New_York` guard, yielding exactly Tuesday 10:00 AM Eastern in EST and EDT, after Monday Night Football.
- Added controlled `workflow_dispatch`: `publish=false` validates/previews; `publish=true` commits a validated candidate.
- Added three acquisition attempts with 20-second timeouts and bounded backoff.
- Added a strict snapshot validator for 32 unique known teams, slots 1–32, year/version identity and `PROJECTED`/`PROVISIONAL`/`FINAL` status.
- Added source retrieval/data-through metadata and ownership-aware change detection.
- Allowed validated `PROVISIONAL` snapshots so playoff-related ordering is explicitly distinguished from `FINAL` rather than misrepresented.
- Preserved the existing backend one-hour runtime cache and last-known-good behavior. Invalid, stale, wrong-year or unreachable publications never replace the cached good snapshot.
- Kept the existing `projected_draft_order` path: round one uses the canonical weekly order; rounds two through seven retain the V25.2 draft-capital ownership artifact; compensatory rows and shared `draft_picks` remain untouched; saved drafts retain session-owned rows and restart baselines.

## December 8 recovery candidate

Candidate snapshot: `2027-2026-12-07`  
Status: `PROJECTED` (not final)  
Data through: Monday, 2026-12-07 / Week 13  
Retrieved: `2026-12-09T00:54:55.289Z` (2026-12-08 7:54 PM EST)  
Primary acquisition: nflverse final game results  
Cross-check: NFL.com Week 14 order (published Dec. 7, 11:06 PM) and the complete Week 13 order/ownership list at The Phinsider.

NFL.com states that record is followed by strength of schedule and that playoff-team positions remain dependent on postseason results. The candidate follows those rules, marks the order projected, calculates SOS from completed opponents, and found no unresolved ties after SOS.

| New | Original club | Current owner | Previous | Move |
|---:|---|---|---:|---:|
| 1 | LAC | LAC | 2 | +1 |
| 2 | MIA | MIA | 3 | +1 |
| 3 | TEN | TEN | 1 | -2 |
| 4 | IND | NYJ | 4 | 0 |
| 5 | NO | NO | 6 | +1 |
| 6 | ATL | ATL | 8 | +2 |
| 7 | ARI | ARI | 5 | -2 |
| 8 | BAL | BAL | 9 | +1 |
| 9 | NYJ | NYJ | 10 | +1 |
| 10 | PHI | PHI | 11 | +1 |
| 11 | TB | TB | 7 | -4 |
| 12 | DAL | NYJ | 12 | 0 |
| 13 | HOU | HOU | 14 | +1 |
| 14 | LV | LV | 13 | -1 |
| 15 | WAS | WAS | 15 | 0 |
| 16 | CLE | CLE | 16 | 0 |
| 17 | LAR | CLE | 22 | +5 |
| 18 | SEA | SEA | 18 | 0 |
| 19 | CAR | CAR | 19 | 0 |
| 20 | GB | DAL | 17 | -3 |
| 21 | NE | NE | 20 | -1 |
| 22 | NYG | NYG | 23 | +1 |
| 23 | CIN | CIN | 24 | +1 |
| 24 | PIT | PIT | 21 | -3 |
| 25 | JAX | PHI | 26 | +1 |
| 26 | KC | KC | 25 | -1 |
| 27 | DET | DET | 27 | 0 |
| 28 | MIN | MIN | 28 | 0 |
| 29 | DEN | DEN | 29 | 0 |
| 30 | BUF | BUF | 31 | +1 |
| 31 | CHI | TEN | 30 | -1 |
| 32 | SF | SF | 32 | 0 |

Ownership changes since the production snapshot: none. The six confirmed traded first-round assets remain IND→NYJ, DAL→NYJ, GB→DAL, LAR→CLE, JAX→PHI and CHI→TEN. The candidate matches the independent complete Week 13 ownership cross-check.

Sources:

- https://github.com/nflverse/nfldata
- https://www.nfl.com/news/2027-nfl-draft-order-biggest-needs-for-every-team
- https://www.thephinsider.com/miami-dolphins-draft/24480835/nfl-draft-order-draft-picks-2027-dolphins-week-13

## Validation

- Candidate schema/order validation: PASS.
- Focused refresh contract: 11/11 PASS.
- Homepage endpoint and new-draft resolver share one cache/snapshot: PASS.
- One-round initialization: 32 canonical regular picks PASS.
- Seven-round initialization: 224 regular picks PASS.
- Later-round real ownership remains sourced from the V25.2 artifact: PASS.
- Saved assignments unchanged when the canonical snapshot advances: PASS.
- No-change refresh: PASS.
- Invalid, stale and failed refresh retain last known good and report the error: PASS.
- EST and EDT Tuesday schedule mapping: PASS.
- Production Vite build: PASS, 711 modules.
- Existing full API bootstrap harness could not be reused against an empty disposable SQLite catalog because it expects the governed 2027 inventory. The focused resolver test covers the changed draft-order behavior without mutating a real database.

## Controlled activation — requires owner authorization

1. Reconcile these draft-order-only paths onto GitHub default branch `fid-persistence-v1.0.1` and the backend release branch. Do not copy unrelated FIE Phase 3 work. Register only this one canonical workflow.
2. Run a manual preview: `gh workflow run draft-order-weekly-refresh.yml --ref fid-persistence-v1.0.1 -f season=2026 -f publish=false` and inspect the validation log.
3. Run the missed publication only after preview approval: `gh workflow run draft-order-weekly-refresh.yml --ref fid-persistence-v1.0.1 -f season=2026 -f publish=true`.
4. Configure Render backend:
   - `LBHT_DRAFT_ORDER_SNAPSHOT_URL=https://raw.githubusercontent.com/lbhtshow-ops/NFL-Mock-Draft-Simulator/fid-persistence-v1.0.1/frontend/src/data/footballIntelligence/nfl/draftOrder/CurrentDynamicDraftOrderSnapshot.json`
   - `LBHT_DRAFT_ORDER_REFRESH_SECONDS=3600`
5. After the environment-triggered backend restart, require `GET /draft-order/current` to report snapshot `2027-2026-12-07`, `provenance.source=REMOTE`, `remoteConfigured=true`, and no `lastError`.
6. Compare the homepage first round with a newly initialized disposable one-round and seven-round draft. Preserve the disposable drafts and confirm older drafts retain their stored order.
7. Observe the next Tuesday run and failure notification before closing operational acceptance.

## Rollback

Disable the workflow, remove `LBHT_DRAFT_ORDER_SNAPSHOT_URL` (or point it back to the last verified publication), and restart only the backend. The service immediately returns to its validated bundled snapshot; existing drafts remain unchanged. If necessary, revert only the data publication commit on the default branch. Do not alter shared draft-pick rows or saved sessions.

## Coordination boundary

Claude’s FIE Intelligence Enrichment Phase 3 checkout was not modified. This isolated branch owns only the draft-order workflow, generator, validator, consumer validation and recovery candidate. Phase 3 reconciliation should retain this as the sole canonical draft-order publication process.

## Gate

Stop for owner authorization. No workflow was registered or dispatched, no Render variable changed, no production deployment or database write occurred, and no commit or push was made.
