# V25.5 Owner Acceptance Procedure (2026-12-09)

**Application URL:** http://127.0.0.1:5176. This is the V25.5 release candidate, already running on this computer.

**Environment:**
- **Code:** the V25.5 release tree.
- **Data:** an isolated copy of the latest production backup (5 December; 126 saved drafts) with:
  - the `e3a9c5d7f1b8` migration;
  - Elijah Green and Jalyn Crawford added.
- **Isolation:** production cannot be reached from this session. Sign in with your normal LBHT member account (identity only).
- **Restart or stop:**

  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File "C:\Users\zeyga\NFL-Mock-Draft-Simulator-main\MDS-v255-claude\frontend\scripts\Start-V255Acceptance.ps1" -Stop
  ```

- **Real phone:** restart with `-FrontendPort 5173` and open http://192.168.86.69:5173. Otherwise use the browser device toolbar at 390 × 844.

## A. Grading acceptance (about 15 minutes)

| # | Do this | Pass when |
|---|---|---|
| 1 | Sign in. Open one of your **existing saved drafts** (for example draft 136 or 141) and its Results. | Selections are exactly as saved. The recap loads with no error. The grade line reads "Graded with grading model 2.2". This browser never cached the old 1.0.0 grade; in production, a grade your browser already cached is kept and preserved on the server. |
| 2 | Start a **one-round Auto draft** controlling Tennessee and finish it. | Results show a class grade, per-pick grades with reasons (value, need, positional value), and "Provisional" talent. |
| 3 | **Reload** Results, then open the same draft in a private window signed in as you. | The identical grade appears in both: it's durable on the server and does not recompute. |
| 4 | Run a draft where you **take best available at each pick**. | A **B-range** grade. The 79.4/C+ example was mislabeled and is now B 86.4; see note 1. |
| 5 | Run a draft with **severe reaches** (for example a kicker or punter early, positions TEN doesn't need). | **D or F**. |
| 6 | Run a draft where **elite players fall** to TEN's top needs. | **A range**. A+ needs authorized elite talent, which no prospect has yet; see note 2. |
| 7 | In a draft, make a **trade** that includes a 2028 pick. | The trade appears in Results with its value assessment; future capital is counted. |
| 8 | At **390 × 844**, open Results. | No horizontal overflow; grade, picks and actions are readable; buttons are tappable. |
| 9 | Search the prospect board for **Elijah Green** (CB, Tulsa) and **Jalyn Crawford** (CB, Ole Miss). | Both appear and can be drafted. |
| 10 | Homepage draft order. | Through Week 13 (games through Dec 7), matching production: LAC, MIA, TEN, IND→NYJ, NO… |

**Notes.**
1. **79.4/C+ resolution.** The engine and its letter bands were right; the example was wrong. It forced an RB at pick 73, which turned an "at-slot" class into a 42-slot reach. The corrected example and its guard are in `V25_5_OWNER_ACCEPTANCE_20261209.md` §2.
2. **Provisional limitation.** No prospect has an authorized FIE talent evaluation yet, so talent is a neutral provisional input:
   - grades say "Provisional";
   - provisional classes stay below A+ by design.

   Once you authorize evaluations, picks switch to "Fully supported" automatically.

## B. Scouting contributor acceptance (about 10 minutes)
Follow `docs/v255/SCOUTING_CONTRIBUTOR_WORKFLOW_ACCEPTANCE_AND_GUIDE.md`, "Live acceptance script":
1. Owner setup.
2. A contributor submits a report.
3. It appears in your review queue.
4. Approve one report and reject one.
5. Revoke access.

Pass: each step behaves as described, and only approved reports appear in Prospect Intelligence.

## C. Checks that need you

| Check | Why it needs you |
|---|---|
| Sign-in and your own saved drafts (A1–A3) | Only your account owns them. |
| Real-phone rendering (optional, A8) | Needs your device. |
| **Decision: snapshot integrity (see below)** | Owner risk acceptance. |
| Reply **"V25.5 accepted"**, or list failures | Opens the production gates. |

**Snapshot integrity: what's protected and what isn't.**
- **What the server now rejects** (23/23 rehearsal checks, including 10 forgery attempts; nothing is stored on rejection):
  - grades that don't match their scores;
  - out-of-range scores;
  - grades for picks that didn't happen or belong to another player or team;
  - unshipped engine versions;
  - evaluations without selections;
  - writes by anyone but the draft's owner.
- **What it can't verify:** a *plausible* score for a real pick. The grading engine runs in the browser.
- **Exposure:** a signed-in member could alter only the grade **they themselves** see for their own draft. Shared-link viewers always get a freshly computed grade. Before V25.5 the same was already possible through the browser's cached grade.
- **To close it fully:** server-side grading (porting or hosting the engine). That's out of scope for this release.

The question for you: accept this limitation for V25.5, or hold the release.
