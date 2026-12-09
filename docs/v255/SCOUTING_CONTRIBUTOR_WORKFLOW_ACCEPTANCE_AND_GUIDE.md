# Scouting Contributor Workflow — Acceptance and Instructions (Priority B)

Date: 2026-12-09 · Code: V57 base (`d021e79`), `backend/apps/contributor_workflow.py` and the admin routes in `backend/main.py`.

## Functional acceptance: 34/34 PASS
- **Environment:** a disposable Postgres 17 (Supabase image) migrated to head, running the real FastAPI app. Only the sign-in step was replaced, by a test identity header.
- **Script:** `docs/v255/rehearse_contributor_workflow.py`.

| Stage | Verified |
|---|---|
| Designation | Only the owner/content admin can create organizations and contributor profiles and link an LBHT account. Non-admins are refused. |
| Discover | `GET /me/scouting-roles` returns `contributor: true` only for the designated account, which shows the **Contributor** navigation. Other members see nothing. |
| Search | The contributor is offered the governed inventory (445 on V57; 447 once Package C is activated). A prospect outside the inventory is refused (422). |
| Create / revise | A draft is created. Attribution always comes from the designation, never from the request body (a forged org/contributor id is ignored). Revisions are recorded and visible to the author. |
| Submit | A report missing a required section (overview, strengths, development areas) is refused (422). A submitted report is locked from editing. Contributors can never publish (403). |
| Review | The owner can return a report with a note; the author sees the note, revises and resubmits. Non-admins cannot publish. |
| Publication | The owner publishes. The report then appears in the public `/prospects/{ref}/contributor-reports` feed, which the Prospect Intelligence Scouting tab reads, refreshing on focus and every 2 minutes. No account ids are exposed. |
| Revocation | Revoking the account removes contributor access and navigation at once. Published reports persist. |
| Withdrawal | An author can withdraw their own published report, which removes it from Prospect Intelligence. Linked evidence becomes unavailable. |
| Isolation | Outsiders cannot list or read another contributor's reports. |

**Not covered (and why):**
- Real Supabase sign-in in the browser. That needs the owner's production sign-in, which only the owner performs.
- The Contributor workspace UI against a live session.

These two steps are the remaining owner acceptance below. Owner-managed infrastructure being in place is not proof.

## Owner instructions (one-time per contributor)
1. Ask the contributor to create a normal LBHT account and send you their **user id**, shown on their account page. Never ask for a password.
2. Sign in as owner, then go to **Scouting Administration**:
   - create the **organization**: display name and biography;
   - create the **contributor** profile under it;
   - choose **Link account** and paste the user id.
3. Review queue: open **Scouting Administration → Reports → Submitted**. For each report:
   - **Return with a note**, or
   - **Publish**. Publishing requires the contributor's publication permission. Archived reports can never be republished.
4. To remove a contributor, use **Unlink account**. Their published reports stay up until you unpublish or archive them.
5. **Live acceptance**, about 10 minutes, with a test contributor account:
   - link the account;
   - confirm the Contributor menu appears for them;
   - have them submit a short report;
   - return it, have them resubmit it, then publish it;
   - open the prospect's Scouting tab as a normal member and confirm the report is shown;
   - unlink the account and confirm their menu disappears.

## Contributor instructions
1. Sign in to LBHT with your own account. After the owner links it, a **Contributor** entry appears in the menu.
2. Choose **New report** and search for the prospect by name. Only prospects in the LBHT inventory can be selected.
3. Fill in **Overview**, **Strengths** and **Development areas** (required).
   - Optional: film context, observation date, references, a YouTube link, and your own grade with its scale. Your grade stays in your report and never feeds LBHT grades.
4. **Save** as often as you like. Every save is kept as a revision.
5. Tick **publication permission** and choose **Submit for review**. You can retract it while it awaits review.
6. If it is returned, read the editor's note, revise, and submit again.
7. Once published, it appears on the prospect's Scouting tab. You can **Withdraw** your own published report at any time.
8. Write only your own observations. Do not copy other publications' text, grades or rankings.
