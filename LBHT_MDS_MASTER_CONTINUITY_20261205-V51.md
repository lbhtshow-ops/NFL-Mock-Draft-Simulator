# LBHT MDS Master Continuity — V51

Generated 2026-12-05. Supersedes V50. **V25 is released to production and complete.** V39–V50 remain valid for history not restated here. **BETA-14 was not started.**

## Production state (verified 2026-12-05)

| Item | Value |
|---|---|
| Release commit | `0fe56778eb2884727bde8855f020569f9b4d55f1` on `release/mds-beta09-private-beta` (Manifest V25 APPROVED) |
| Database | `c6e8a0b2d4f6` (migrated at G3; projections table empty) |
| Backend | Render `lbht-mds-api`. V25 deploy `dep-dc9qik3m8hqs739ciho0`; **live** seed-restoration deploy `dep-dc9qju5g1s2s73b4d3hg`; Auto-Deploy Off |
| Frontend | Vercel `lbht-mds` deployment `dpl_VoduW9eUdVUGvwEpy9S9n9M5iWUR`, serving `https://draft.lbhtshow.com` |
| Environment | `LBHT_P28_DRAFT_CAPITAL_SEED_AUTHORIZED=true`; `LBHT_FACTS_DISTINCT_PER_HOUR=40`; `LBHT_FACTS_DISTINCT_PER_DAY=60`; `LBHT_FACTS_PER_MINUTE` unset |
| Inventory | 446 rows / 445 runtime identities / **442 draftable**; additions at ranks 442–445; P27-B2 pending 0 |
| CFBD | **Withheld.** Empty table; inquiry not sent; ledger 70 |
| Pre-release backup | `D:\LBHT\MDS Production Backups\mds-production-a3c5e7f9b2d4-20261205-004437.dump` (SHA-256 `D8BB10EA…37D8`, re-verified) |

## Gates

| Gate | Result |
|---|---|
| G1 | PASS (V50) |
| G2 | PASS (V50) |
| G3 | PASS (V50) |
| G4 | PASS (V50) |
| G5 | PASS (V50) |
| **G6** | **PASS.** Deployment API gates PASS. Domain → `dpl_VoduW9e…`. Compiled bundle: 33 assets byte-identical, 20 identical after chunk-name normalization, and 1 differing only by the environment-enabled Supabase auth client. No forbidden markers. |
| **Final smoke** | **PASS.** Signed out 32/32. Signed in, draft 127: creation, capital at creation, filters (442 / DE 9 / DT 42 / EDGE 57), searches, statistics-unavailable state, trade with the "Saving trade…" busy state and no routine notice, picks, completion. 57/57 backend calls returned 2xx; no console errors. |

**Details:** `LBHT_MDS_V25_PRODUCTION_RELEASE_COMPLETION_REPORT_20261205.md`.

## Not exercised in production (covered elsewhere)

- **Incoming-offer Disable:** no offer was generated. Covered by the 21/21 automated checks; the control is present in the bundle.
- **Seed-off window backfill:** verified in V47.

## Corrections in V51

- **Release plan URL:** `/players/by_year?year=2027` (returns 422) corrected to `/players/by_year/?year=2027`.
- **D: checkpoint:** the D: copy of V50 was truncated before G4; re-synced from the dev copy.

## Open items (non-blocking)

1. Owner: confirm the Disable button when an incoming offer next appears.
2. Owner: send the CFBD inquiry. On a written reply, follow `LBHT_MDS_CFBD_DEFERRED_ACTIVATION_PROCEDURE_20261205.md`, which needs separate authorization.
3. Draft Room speed showed "Slow" although "Very fast" was chosen at setup (likely pre-existing). Investigate later.
4. DL team-fit need for the 7 remaining DL labels.
5. Toviano's school.
6. Test draft 127 in the owner's account: keep or delete as preferred.
7. `release/mds-beta09-private-beta` is ahead of `main` by the V25 commit. Merging is a separate decision.

## V25.1 critical Scouting hotfix preparation

Production defect reproduced 2026-12-05 against frontend deployment `dpl_VoduW9eUdVUGvwEpy9S9n9M5iWUR` and release commit `0fe56778eb2884727bde8855f020569f9b4d55f1`.

- **Observed exception:** `Error: API route not approved`, originating in the frontend API router when the shared Scouting tab mounted `ProspectNews`; the component stack entered `P28ProspectIntelligenceLoader` and activated `P29WorkspaceErrorBoundary`.
- **Root cause:** `LBHTPublicApiClient` authorized the read-only `/live-wire` endpoint, but the outer `LBHTApiRouter` public allowlist did not. `ProspectNews` called `lbhtApi.get("/live-wire")` during its mount effect. The outer router threw synchronously before a request existed and before the component's Promise rejection handler could run.
- **Scope:** systemic for every prospect because the same child mounts for every Scouting view. It is not a prospect-record or `defaultScoutingProfile` import/export failure. The V25 source and compiled path use the valid `defaultScoutingProfile` export.
- **Repair:** add only exact `GET /live-wire` routing to the outer public allowlist. No backend, database, inventory, configuration, draft-state, contributor workflow, scouting content, or CFBD change.
- **Why prior validation missed it:** P35-R1 explicitly did not complete browser acceptance and its focused diagnostic exercised structured contributor text, not the later BETA-13 `ProspectNews` mount or the two-layer production API allowlist. V25 final smoke stayed on Overview and recorded no Scouting-tab navigation.
- **Validation:** V25.1 route regression PASS across the complete 446-row physical frontend inventory, covering all 445 governed runtime identities and the preserved non-governed legacy row; four additions and five newly authorized identities verified; existing BETA-06DE public-routing regression PASS; production-configured Vite build PASS (711 modules, 10.87 s).
- **Release state:** prepared only. No commit, push, deployment, database operation, inventory mutation, configuration change, CFBD action, or spending occurred. Owner deployment authorization is required.

Hotfix package: `LBHT_MDS_V25_1_SCOUTING_HOTFIX_20261205.md` and `LBHT_MDS_V25_1_HOTFIX_MANIFEST_20261205.txt`.
