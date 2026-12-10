# Maintenance RC — release sequence and owner acceptance (one procedure)

Scope: Draft Recap wording, contributor onboarding, administrator redesign, logo/photo uploads, member search.
Not included: team needs, grading, C1/C2/C3, Package D. V25.5 behaviour is otherwise unchanged.
Nothing below has been run against production. Every step marked **OWNER** is yours.

## A. What was verified locally (no production contact)

| Area | Result |
|---|---|
| Media + member search suite (SQLite) | 25/25 |
| Same suite on an isolated PostgreSQL database migrated with alembic | 25/25 (RLS on, no anon/authenticated grants) |
| Existing contributor suites (BETA-06F, BETA-10) | 37/37, 19/19 |
| Real upload in the browser, live local backend + isolated Postgres | 1200×600 PNG → stored and served as 512×256 WebP and rendered; photo 400×400 |
| Inactive analyst | photo withheld publicly (404); admin shows "Saved, not shown" with the reason |
| Oversized (>5 MB) and >40 MP images | rejected (the 40 MP check was a real gap, fixed: Pillow only refuses at 2×) |
| Removal / deactivation | images are cached 5 minutes at most (was 1 day, immutable) |
| Onboarding, admin, reader at 375 px and desktop | no horizontal overflow; checklist left-aligned; 40 px touch targets; Hide persists |
| Member search | members-platform function tested in an isolated database: admin-only, prefix username or exact email, max 10, no table access, anon refused |
| Migration sequence | rehearsed from the production revision e3a9c5d7f1b8 → b7d41e9c2a60 → (later) Package D d7f1b3c5e9a2: one head, downgrade and re-upgrade clean |
| Frontend build | passes |

Fixed during acceptance: `b7d41e9c2a60` was missing from the draft-capital `AUTHORIZED_REVISIONS` list. Without the fix,
new 2027 sessions would fail their schema check after the migration wherever draft-capital seeding is enabled.

## B. Release sequence (corrected 2026-12-10)

The authoritative sequence, compatibility matrix and rollback are in `release/V25_6_RELEASE_MANIFEST.md`. In short:
1. Make a **verified** fresh backup (`release/v256_verified_backup.py`).
2. Deploy the **backend**.
3. `alembic upgrade b7d41e9c2a60`.
4. Deploy the **frontend**.
5. Run the acceptance below.
6. Optionally, activate members-platform search (precheck first).

Order matters: the V25.5 backend refuses draft-capital seeding on the migrated schema. So migrate only after the V25.6 backend is live, and on rollback downgrade before redeploying V25.5, exporting images first.

## C. Owner acceptance in production (about 20 minutes)

Use one throwaway analyst under a throwaway organization, both named "TEST – remove". Link it to a second member account you control.

1. **Images.**
   - Upload an organization logo and an analyst photo. Each should show "saved" and render.
   - Try a non-image file; it is refused.
   - Replace the logo. The new one shows.
2. **Member search** (if step B5 was done).
   - Search 3+ characters of the test member's username; they appear.
   - Search a partial email; you are asked for a full address.
   - Link the account.
3. **Onboarding.** Sign in as the test member on a phone. "Getting started" shows with the analyst name and organization, and the buttons are easy to tap. Hide it, reload, and confirm it stays hidden.
4. **Return.** As the member, write a short report and choose *Submit for review*. As admin, choose *Return for changes* with a note, then *Send back for changes*. The member sees the note.
5. **Revision and resubmission.** As the member, edit the report and choose *Resubmit*. Admin sees it in *Awaiting review* with the new revision number.
6. **Retraction.** As the member, *Retract to edit* while it awaits review. It returns to draft.
7. **Publication and withdrawal.**
   - Resubmit, then as admin choose *Publish*. It appears on that prospect's Prospect Intelligence page with name, photo, organization and date.
   - As the member, choose *Withdraw*. It leaves public view.
   - Publish again, then as admin choose *Withdraw*.
8. **Revocation.** As admin, *Revoke access* on the analyst. The member can no longer open the contributor workspace, and their earlier reports keep their history.
9. **Remove the existing Darian Mensah test report** (from V25.5 acceptance, prospect `app-prospect:2027:darian-mensah`).
   - As admin, find it under *All reports*.
   - If it is published, choose *Withdraw*, then *Archive*.
   - Confirm Darian Mensah's Prospect Intelligence page no longer shows it.
10. **Remove the test content.**
   - *Archive* each test report.
   - *Remove* the photo and logo; they stop loading within 5 minutes.
   - Set the test analyst and organization inactive.
   - Confirm the prospect page shows nothing from them.
   - Archiving is reversible; nothing is hard-deleted.

**Accept if** steps 1–10 behave as described. **Roll back if** anything in the draft simulator, War Room or recap changes behaviour: follow the manifest rollback, in order: previous frontend, export images, `alembic downgrade e3a9c5d7f1b8`, then the V25.5 backend.

## D. Recorded limitation

Auto Draft performance is unchanged in this release (no performance work, by instruction). Refreshing trade history during Auto Draft is deferred.
