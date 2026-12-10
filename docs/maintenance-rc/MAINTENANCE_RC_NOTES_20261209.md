# Maintenance RC (after V25.5): presentation and contributor scouting

Status: local, uncommitted, not deployed. Worktree `MDS-v255-claude`, detached at `925e76b`. Team-needs work is kept separately reviewable in `MDS-needs-candidate`. C1, C2, C3 and Package D are not included or deployed. V25.5 stays as deployed.

## C. Draft Recap (presentation)

- "Provisional" no longer appears in the primary view.
  - Picks without a complete LBHT scouting evaluation say "Scouting evaluation incomplete".
  - Where a scouting report exists but the evaluation isn't complete, the text says so: "An LBHT scouting report on {player} exists, but his evaluation isn't complete yet."
- Every pick's wording names the factors actually used (for example draft value, team need, positional value).
- Confidence, model status and weights stay in the expanded "Grading details".
- Grades, colors, snapshots, logos and layouts are unchanged.
- Verified on the local preview (0 occurrences of "Provisional"). V25.4 regression: 12/12.

## D. Auto Draft

- No performance changes (none authorized).
- **Limitation:** there is still no authenticated end-to-end timing comparison of Auto Draft in production. Earlier measurements were client-side decision timings only.
- The background trade-history refresh is deferred. Transactions, trades and Broadcast pacing are preserved.

## E. Contributor Scouting

1. **Logo and analyst photo uploads** (`backend/apps/contributor_media.py`, `components/scouting/ScoutingImageField.jsx`)
   - Administrators only. The flow is preview first, then Save/Replace; Remove is also available.
   - The browser checks type (PNG, JPEG, WebP) and size (5 MB or less).
   - The server decodes and verifies the image, rejects non-images and anything under 64 px, flattens animation, resizes (logo fits 512 px; photo is cropped square to 400 px) and re-encodes as WebP with no metadata.
   - Images are stored privately in Postgres and served at `/scouting/media/<id>.webp`, only while an ACTIVE organization or analyst uses them.
   - Replaced and removed images are deleted. Every upload, replacement and removal is audited.
2. **Member search** (`GET /admin/scouting/members/search`)
   - Administrators only. Searches by username prefix or exact email; wildcard and filter characters are rejected.
   - Audited without storing the query.
   - Least privilege (V7 revised): the members platform exposes one function, `lbht_admin_member_lookup` (docs/maintenance-rc/members-platform/), returning only id, username and email (max 10) to a members-platform administrator. MDS calls it with the administrator's own token; no service-role or directory credential exists. Answers 503 until the function is applied; linking by account ID remains.
3. **Guided onboarding** (Contributor Studio)
   - A "Getting started" checklist covers profile, report format plus tour, first draft, submitting for review, and what publication shows.
   - It disappears once a report has been sent for review, or when the contributor hides it.
4. **Separate management**
   - Scouting Administration now has three views: Review reports, Analysts and organizations, and Write a report.
   - The administrator tutorial points at the view switcher when a step's section is on another view.
5. **Readable review**
   - Reports stack vertically.
   - "Read report" opens a single 72-character column with a facts panel (prospect, analyst, evaluation date, contributor grade, publication permission) and the report's natural section names.
   - New tab: Drafts.
6. **Published reports**
   - Each report leads with the analyst's photo (or initials), name, organization with logo, evaluation date, and a contributor-grade badge with its scale.
   - Each report also states: "The contributor grade is this analyst's own opinion, not an LBHT evaluation."
7. **Terminology and typography**
   - "Analyst" and "evaluation date" are used consistently, with the report guide's section names.
   - The capitalize transform that turned sentences into Title Case is removed.
   - The base text is 1rem with 1.55–1.7 line height.

Permissions, editorial controls, attribution and the contributor-grade vs LBHT-evaluation distinction are unchanged.

**Checks**
- New backend suite `backend/tests/test_maintenance_contributor_media.py`: 25/25 (also 25/25 on an isolated migrated PostgreSQL database).
- Existing suites: 37/37 (BETA-06F) and 19/19 (BETA-10).
- `vite build` passes; the V25.4 regression is 12/12.
- Fixture preview (DEV only): `/__dev/scouting-preview`. Its screens were checked in the browser, with no console errors.

**Activation needs** (owner gates)
- Apply migration `b7d41e9c2a60` (`scouting_media_assets`; RLS enabled and Data API privileges revoked in the same transaction). Add it to `draft_capital_materializer.AUTHORIZED_REVISIONS` in the same step.
- Install `pillow==11.3.0` (added to `requirements.txt`).
- Optionally apply the members-platform lookup function (no credential needed).

**Remaining production acceptance** (owner-run, core flow already passed)
- Return, revision, resubmission, withdrawal and revocation.
- Test content must not stay publicly visible: withdraw or archive test reports, and remove test images. Removed images stop being served immediately.


Superseding procedure: see OWNER_RELEASE_AND_ACCEPTANCE_20261210.md (release sequence, Package D coordination, owner acceptance).