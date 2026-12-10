# V25.6 maintenance release — manifest and release sequence (prepared 2026-12-10, NOT released)

**Base:** production V25.5 at commit `925e76b`, database revision `e3a9c5d7f1b8`.

**Status:** ready for owner approval. Nothing has been committed, pushed, migrated or deployed.

**Excluded, and verified absent from the diff:** team needs, grading 2.3.0, C1/C2/C3 and Package D. The diff's only "DRAFT_EVALUATION_VERSION" text is an existing log line in the V25.4 regression script.

## 1. Contents (MDS-v255-claude against 925e76b: 16 tracked files changed, 395+/97-, plus new files)

| Area | Files |
|---|---|
| Draft Recap wording | `P28DraftRecap.jsx`, `DraftResultsPreview.jsx`, `p28-results.css` |
| Contributor onboarding and admin redesign | `ContributorScoutingWorkspace.jsx`, `ContributorScoutingAdmin.jsx`, `ContributorScoutingReports.jsx`, `lbht-scouting.css`, `LBHTApiRouter.js`, `lbhtApi.js`, `contributor_workflow.py` (profile carries `avatar_url`) |
| Logo and photo uploads | new `backend/apps/contributor_media.py`, new `ScoutingImageField.jsx`, `backend/main.py` (router), `requirements.txt` (`pillow==11.3.0`) |
| Migration | new `alembic/versions/b7d41e9c2a60_create_scouting_media_assets.py` (down `e3a9c5d7f1b8`) |
| Draft-capital compatibility | `draft_capital_materializer.py`: `b7d41e9c2a60` added to `AUTHORIZED_REVISIONS` |
| Member search (optional activation) | backend endpoint in `contributor_media.py`; members-platform SQL in `docs/maintenance-rc/members-platform/` (precheck, then function) |
| Development only | `ScoutingPreview.jsx` plus its `App.jsx` route. Mounted only when `import.meta.env.DEV` or `VITE_ENABLE_FID_DRAFT_ROOM_PREVIEW=true` |
| Tests | new `backend/tests/test_maintenance_contributor_media.py`; `runV254CandidateRegression.mjs` |

## 2. Compatibility verified (isolated databases on the local rehearsal cluster only)

| Backend | Database revision | Result |
|---|---|---|
| V25.5 (production code) | `e3a9c5d7f1b8` | Healthy; draft-capital revision check passes |
| **V25.6** | `e3a9c5d7f1b8` (before migration) | Healthy; draft-capital check passes. Image endpoints answer **503** until the table exists (changed from 500 during this check) |
| V25.6 | `b7d41e9c2a60` | Healthy; uploads work (25/25 on PostgreSQL); draft-capital check passes |
| **V25.5 (production code)** | `b7d41e9c2a60` | **Draft-capital check FAILS** ("schema revision mismatch"). New 2027 sessions would error wherever draft-capital seeding is enabled |

Consequences:
- **The backend must be deployed before the migration.**
- **A rollback must downgrade the migration before V25.5 is redeployed.**
- Neither tree creates tables at startup, and V25.6 adds no columns to existing tables.

## 3. Pre-production verification (completed 2026-12-10, local only)

| Check | Result |
|---|---|
| Release candidate frozen | Local branch `release/v25.6-rc1`; commit recorded in the continuity record (this file is inside that commit) |
| Exclusions | Diff against `925e76b` holds no team-needs, grading 2.3.0, C1/C2/C3 or Package D code. Production bundle scanned: 0 occurrences of `FIETeamNeedsAssessment`, `2.3.0-candidate`, `NEED_EVIDENCE_WEIGHT`, `insufficientEvidenceNeutral`, intelligence-projection endpoints |
| Preview flags and bundle | Built with no preview flags. The `/__dev/scouting-preview` route string is absent. Vite still emits an unrouted `ScoutingPreview-*.js` chunk, the same pattern as V25.5's existing preview chunks (fixtures only; no route mounts it) |
| Backup script | `v256_verified_backup.py` end to end on a local stand-in: 22 tables, 0 row-count mismatches |
| Protected fingerprints | `v256_protected_fingerprints.py` on a production-like rehearsal copy (15,172 draft-capital assets, 8,098 baselines, 152 trades, 9,048 mock picks): capture at `e3a9c5d7f1b8` → migrate → compare **PASS**. A one-character change to a team row → **FAIL**, as required |
| Rollback with images | `v256_media_rows.py`: export 2 images → downgrade (logo reference kept) → upgrade → restore: identical digest, bytes verified against stored SHA-256; a second restore refuses to overwrite |

## 4. Release gates (owner authorization at every gate)

Use one PowerShell window in this checkout with the venv active. To set the URL without echo:
```powershell
$s = Read-Host "Production DATABASE_URL" -AsSecureString; $env:DATABASE_URL = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)); Remove-Variable s
```
The helper scripts prompt on their own (hidden). Clear the variable afterwards with `Remove-Item Env:DATABASE_URL`.

| Gate | Step | Command or action | Proceed only if |
|---|---|---|---|
| 1 | Verified production backup | `python docs/maintenance-rc/release/v256_verified_backup.py --out D:/LBHT/Backups/V25_6` | `"verified": true`, revision `e3a9c5d7f1b8` |
| 1b | Protected baseline | `python docs/maintenance-rc/release/v256_protected_fingerprints.py capture --out D:/LBHT/Backups/V25_6/fingerprints-before.json` | It prints table counts |
| 1c | Preview flags | Vercel → Project → Settings → Environment Variables (Production) | `VITE_ENABLE_FID_DRAFT_ROOM_PREVIEW` and `VITE_ENABLE_FOOTBALL_INTELLIGENCE_OPS` are absent or not `true` |
| 2 | Backend deployment | Push the RC branch / merge as you normally release; Render builds it (installs Pillow) | Render deploy live |
| 3 | Backend on the existing schema | Open `/` and `/teams`; start one 2027 mock draft; `GET /scouting/media/00000000-0000-0000-0000-000000000000.webp` answers **503** (after migration: 404) | All behave; draft capital loads |
| 4 | Migration | `python -m alembic upgrade b7d41e9c2a60` | Output shows `Running upgrade e3a9c5d7f1b8 -> b7d41e9c2a60`; `python -m alembic current` shows `b7d41e9c2a60` |
| 5 | Schema, security, draft capital | `python docs/maintenance-rc/release/v256_protected_fingerprints.py compare --baseline D:/LBHT/Backups/V25_6/fingerprints-before.json`; in Supabase SQL: `select relrowsecurity from pg_class where relname='scouting_media_assets'` (true) and `select has_table_privilege('anon','public.scouting_media_assets','select')` (false); start one 2027 mock draft | Verdict **PASS**, RLS true, anon false, draft capital loads |
| 6 | Frontend deployment | Vercel production deploy of the same commit | Site loads |
| 7 | Production acceptance | `OWNER_RELEASE_AND_ACCEPTANCE_20261210.md` section C, including removing the Darian Mensah test report; then re-run the gate-5 compare | All steps behave; compare PASS (member tables may show new member drafts) |

Optional, separate authorization: member search (precheck SQL, then the function). It stays disabled until then.

## 5. Rollback (ready to run; rehearsed)

Order matters. **Never run the V25.5 backend on `b7d41e9c2a60` with draft-capital seeding enabled.**

| # | Step | Command or action |
|---|---|---|
| R1 | Frontend back to V25.5 | Vercel → Deployments → the previous production deployment → **Promote to Production** |
| R2 | Preserve images | `python docs/maintenance-rc/release/v256_media_rows.py export --file D:/LBHT/Backups/V25_6/scouting_media_assets.copy` (note the printed digest) |
| R3 | Schema back to V25.5 | `python -m alembic downgrade e3a9c5d7f1b8`, then `python -m alembic current` shows `e3a9c5d7f1b8` |
| R4 | Backend back to V25.5 | Render → the service → Deploys → the deploy of `925e76b` → **Rollback to this deploy** |
| R5 | Confirm | `v256_protected_fingerprints.py compare` against the gate-1b baseline → PASS; start a 2027 mock draft |

Image **references** (`logo_url`, `avatar_url`) are kept by the downgrade. While rolled back, V25.5 does not serve them. Leave them in place so re-release restores everything.

**Re-release later:**
1. Run gates 2–4.
2. `python docs/maintenance-rc/release/v256_media_rows.py restore --file D:/LBHT/Backups/V25_6/scouting_media_assets.copy`. The digest must equal the R2 digest.
3. Run gates 5–7.

## 6. Members Platform: least privilege and compatibility

- **Authorization.** MDS calls one function with the administrator's own access token and the public anon key.
  - It holds no service-role or directory credential.
  - The function is `security definer`, `search_path=''`, `stable`. It checks the caller is a members-platform administrator (`profiles.is_admin`), else error 42501.
  - It accepts only a 3–32-character username prefix (max 10 results) or a full, valid email (max 1).
  - It returns id, username and email only.
  - `anon` cannot execute it; direct table access is not granted.
- **Verified** in an isolated database: non-admin refused, anon refused, wildcard and partial email refused, underscore escaping correct.
- **Centralized platform development.** The function depends only on `public.profiles(id uuid, username text, email text, is_admin boolean)`.
  - The precheck script detects drift before activation.
  - If the centralized platform later moves admin status or profiles elsewhere, only this function changes; MDS calls it by name.
  - Nothing else in V25.6 touches the members platform.
