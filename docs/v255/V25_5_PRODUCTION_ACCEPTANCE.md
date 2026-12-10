# V25.5 Production Acceptance (G7, owner sign-in), 2026-12-09

**Where:** https://draft.lbhtshow.com, signed in with your member account.

**Already verified without sign-in** (recorded in `V25_5_RELEASE_MANIFEST.md` §6):
- the custom domain serves V25.5;
- the compiled bundle passes;
- the backend, database revision, draft order, both prospects, contributor reads and the homepage are correct.

**Disposable drafts:** use new drafts for these checks, keep them, and note their IDs. Don't edit or delete any member draft.

## About 20 minutes, desktop first

| # | Do this | Pass when |
|---|---|---|
| 1 | Open existing saved draft **141** and its Results. | Selections are unchanged. Its recap grade is the same as before the release. If this browser had cached the 1.0.0 grade, it's still shown and labeled with its model. |
| 2 | On the home page, choose **Standard**, **Very fast**, **Silent offers**, then click another mode card and back to **Standard**. Control **TEN**, **1 round**. Enter the Draft Room. | Very fast and Silent offers are still selected before entering. The room's speed menu shows **Very Fast** and offers show **Silent**. |
| 3 | Search the board for **Elijah Green** and **Jalyn Crawford**. | Both are listed as CB (Tulsa and Ole Miss). |
| 4 | Make one **trade** with a CPU team that includes a 2028 pick, then finish the draft. | The trade completes and no offer popup appears (Silent). Results lists the trade with its value assessment, and future capital counts. |
| 5 | On Results, read the grade. | The class grade and pick grades show reasons. Grade colors follow the band (A green → F red). The Provisional label is shown. The grade line names grading model 2.2. |
| 6 | **Reload** Results. Then open the same draft on your **phone** (or another browser) signed in as you. | The grade is identical everywhere (durable server snapshot). The phone layout has no sideways scrolling and the buttons are tappable. |
| 7 | **Share** the draft and open the link in a private window. | The shared page shows the grade and picks. |
| 8 | Start an **Auto** 1-round draft for any team. | It completes 32/32 picks and Results render. LAC holds pick 1 (V57 order). |
| 9 | **Scouting contributors:** in Scouting Administration, run `SCOUTING_CONTRIBUTOR_WORKFLOW_ACCEPTANCE_AND_GUIDE.md` "Live acceptance script" steps 1–5 with your designated contributor. | The contributor submits a report, it reaches your queue, approve/reject works, revoke works, and only approved reports show in Prospect Intelligence. |
| 10 | In any Draft Room, open **Prospect Intelligence** for a familiar prospect. | Statistics, measurements and scouting content are present as before the release. |

Reply **"G7 PASS"** with the draft IDs you used, or list each failing step. Rollback is in `V25_5_RELEASE_MANIFEST.md` §8, and every path preserves user activity.
