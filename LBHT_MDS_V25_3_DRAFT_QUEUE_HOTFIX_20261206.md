# LBHT MDS V25.3 — Draft Queue Responsive Layout Hotfix

## Root cause

Draft Queue rows reused the generic Big Board `.p28-prospect-id` and `.p28-row-actions` classes. Later-loaded P35 desktop and mobile presentation layers treated every board article as a Big Board row. Their fixed 218px action track, minimum action widths, and high-specificity `display: contents` placement overrode the earlier queue grid. At narrow panel widths the controls consumed the identity track, causing character-by-character names, truncated school/rank text, and tall cards. Viewport-only media queries also failed when the hybrid desktop workspace produced a narrow queue container inside a wide viewport.

## Correction

- Added a dedicated `.p28-queue-entry` boundary and visible per-entry availability status.
- Assigned queue-only grid areas for priority, identity, status, reorder controls, and actions.
- Prevented character-level breaking while allowing normal multi-line names.
- Moved actions to their own row where panel width requires it.
- Added queue container queries at 520px and 390px, independent of viewport width.
- Kept 42px mobile action targets and the existing five-item mobile navigation unchanged.
- Kept all queue state, ordering, persistence, team scoping, eligibility, Scout, Draft, Remove, Clear Queue, drag/drop, and Up/Down handlers unchanged.

## Validation

- Permanent targeted regression: `node frontend/scripts/verifyV253DraftQueueLayout.mjs` — **14/14 PASS**.
- Production-configured Vite build: **PASS**, 711 modules transformed.
- Deterministic browser fixture contains 17 prospects with short/long names and varied position/logo placeholders. Before/after PNGs were rendered at 1920×1080, 1440×900, 1280×720, 768×1024, 430×932, 390×844, and 360×800.
- Exact queue-container renders were additionally captured at 430px, 390px, and 360px inside a 768px viewport. These verify the hybrid-workspace case that viewport media queries alone missed.
- Visual inspection: full prospect identity, school/rank, status, reorder controls, and Scout/Draft/Remove actions are present; no character-by-character wrapping, overlap, excessive height, or horizontal queue overflow.
- Empty/small queue behavior remains the existing component path; the 17-entry fixture covers long scrolling. Available and drafted counts and the drafted section remain unchanged.
- User/CPU clock state, Broadcast/Standard behavior, queue persistence, and Big Board behavior are untouched by the component logic and protected by the targeted source assertions. No backend or data code changed.
- V25.1 Scouting code is unchanged; the successful production build includes the existing correction.

## Evidence

Screenshots are under `frontend/evidence/v25.3-draft-queue/`. Representative files:

- Desktop: `before-1440x900.png`, `after-1440x900.png`
- Tablet: `before-768x1024.png`, `after-768x1024.png`
- Exact mobile container: `before-container-360px.png`, `after-container-360px.png`

Windows headless Chrome enforces a minimum layout viewport near 500px. Therefore the sub-500 viewport PNGs are retained as renderer evidence, while the authoritative 430px/390px/360px checks use exact queue container widths inside a supported viewport.

## Deployment and rollback

Deployment, after owner authorization: commit and push the exact V25.3 manifest to `release/mds-beta09-private-beta`; confirm Render Auto-Deploy remains Off; deploy only the Vercel frontend with the approved release tooling; verify the production domain and targeted Draft Queue/Scouting smoke tests. Do not deploy the backend.

Rollback: restore Vercel deployment `dpl_AttQpaV7nFt9qnPdma9vQZLTEMy6` (V25.1 frontend). The live V25.2 backend `2f130d9f9076d89b945b7bee06f145343bb6dc2c`, Render deployment `dep-dcamps8u01pc73dnrmpg`, database, and `LBHT_P28_DRAFT_CAPITAL_SEED_AUTHORIZED=true` remain unchanged.

## Release state

Prepared only. V25.3 is not committed, pushed, or deployed. Owner authorization is required for those operations.
