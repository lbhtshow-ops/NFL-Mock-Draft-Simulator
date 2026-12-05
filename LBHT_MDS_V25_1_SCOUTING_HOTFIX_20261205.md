# LBHT MDS — V25.1 Critical Scouting Hotfix

Prepared 2026-12-05 from production baseline `0fe56778eb2884727bde8855f020569f9b4d55f1`. Status: implementation and release preparation complete; deployment not authorized.

## Exact root cause

The shared Scouting tab mounts `ProspectNews`, which calls `lbhtApi.get("/live-wire")`. The inner `LBHTPublicApiClient` already authorized `/live-wire`, but the outer `LBHTApiRouter` omitted it. The outer router therefore threw `Error: API route not approved` synchronously. Because the throw happened before a Promise was returned, the news loader's `.catch()` could not handle it and `P29WorkspaceErrorBoundary` replaced Prospect Intelligence for every prospect.

The browser component stack began at the Scouting child (`Xn` in the minified production chunk), then `DraftProspectIntelligenceWorkspace` (`Sa`), `P28ProspectIntelligenceLoader` (`Pa`) and the workspace boundary. No network request was required to trigger the failure.

The historical default-scouting import/export issue was investigated and ruled out. V25 imports and exports `defaultScoutingProfile` consistently; no `defaultScoutingReport` symbol exists in the production baseline.

## Why validation missed it

P35-R1 explicitly reported that browser automation was not accepted and did not exercise the full production tab interaction. Its regression checked the contributor structured-text renderer, not a mounted Scouting tree. BETA-13 later added `ProspectNews` and authorized `/live-wire` in the transport client, while its checks only asserted that inner allowlist. The outer router was not tested. The V25 production smoke remained on Overview, so no Scouting child effect executed.

## Change

The frontend outer router now authorizes exactly `/live-wire` as a public read-only route. Existing router behavior still rejects mutations and adjacent paths such as `/live-wire/private`. No exception is suppressed and no content fallback was fabricated.

Changed files:

- `frontend/src/auth/LBHTApiRouter.js`
- `frontend/scripts/runBeta06DEProspectIntelligenceRenderRegression.mjs`
- `frontend/scripts/runV251ScoutingHotfixRegression.mjs`
- `LBHT_MDS_MASTER_CONTINUITY_20261205-V51.md`
- this report and the hotfix manifest

## Validation results

- Production reproduction: PASS (defect reproduced); exact exception and component stack captured in Chrome DevTools.
- `node scripts/runV251ScoutingHotfixRegression.mjs`: PASS.
  - Exact failing `/live-wire` call routes through the public client.
  - All 446 physical frontend inventory rows exercised, covering all 445 governed runtime identities plus the preserved non-governed legacy row.
  - Jackson Harris, Audavion Collins, Fred Johnson and Evan Johnson present.
  - Yhonzae Pierre, Keon Sabb, Koi Perich, T.J. Moore and Corey Myrick present and authorized.
  - Adjacent route remains rejected.
- `node scripts/runBeta06DEProspectIntelligenceRenderRegression.mjs`: PASS, 8 checks.
- `npm run build`: PASS, Vite 6.3.5, 711 modules, 10.87 seconds.
- `git diff --check` for hotfix code/tests: PASS.

The root failure was independent of complete, incomplete, unavailable and contributor-authored scouting payloads: it occurred before those payloads were rendered. The all-inventory route regression therefore covers every data-availability class at the shared failure boundary. Existing contributor report retrieval, structured-text adaptation, submission, review and publication code is unchanged.

No claim is made that this un-deployed build has passed a production browser smoke. That smoke is the first post-deployment gate below.

## Accelerated frontend-only deployment

1. Create a clean hotfix worktree from `0fe56778eb2884727bde8855f020569f9b4d55f1`.
2. Apply only the manifest files and verify their SHA-256 values.
3. Run both Node regressions and `npm run build` with production configuration.
4. Confirm backend, database revision `c6e8a0b2d4f6`, inventory, Render environment and CFBD-withheld state are unchanged.
5. Deploy the compiled frontend to a Vercel preview first.
6. In desktop and standalone mobile viewports, open representative complete, incomplete, unavailable and contributor-authored prospects; navigate every Prospect Intelligence tab; require zero console errors and no workspace boundary.
7. Exercise the four additions and five authorized identities, then promote the exact preview deployment to `draft.lbhtshow.com`.
8. Repeat the Scouting smoke against production and record the deployment ID in continuity.

Stop conditions: any console exception, workspace boundary, inventory/count drift, contributor workflow regression, changed draft state, CFBD activity, or manifest mismatch.

## Rollback

Reassign `draft.lbhtshow.com` to V25 deployment `dpl_VoduW9eUdVUGvwEpy9S9n9M5iWUR`. No backend rollback, database migration, inventory repair or configuration reversal is required. Re-run the signed-in draft landing/Overview smoke after alias restoration. Existing drafts remain unchanged because V25.1 has no persistence mutation.

## Authorization boundary

No commit, push or deployment has been performed. Await owner authorization before deployment.
