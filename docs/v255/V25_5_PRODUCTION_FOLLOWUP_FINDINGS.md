# V25.5 Production Feedback: Findings and Local Corrections

2026-12-09. V25.5 stays in production unchanged.

Nothing in this document has been deployed. The only local change is the Draft Recap readability candidate (B), in the V25.5 worktree, uncommitted. Team-need scores and methodology are unchanged pending owner review. C1, C2, C3 and Package D are not deployed.

## A. Auto Draft performance

**Finding:** V25.5 introduced no Auto Draft slowdown. Every step on the Auto path costs the same as V25.3.

### How it was compared

- **Code:** the pick engine, trade engine, backend pick save and draft data are byte-identical between `851c163` (V25.3 production) and `925e76b` (V25.5).
- The Draft Room changed in two places only:
  - the trade chart moved into a shared module with identical values;
  - the speed menu fix.

### Measured cost of each step

| Step (7 rounds, 257 picks) | V25.3 | V25.5 |
|---|---|---|
| CPU pick decision, median per pick | 4.6–5.3 ms | 4.9 ms |
| CPU pick decision, whole draft | 1.27–1.48 s | 1.37–1.41 s |
| Backend pick-save validation, rebuilt on every pick | 3.1 ms (445 rows) | 3.6 ms (447 rows) |
| Production round trip, median (15 samples) | 76 ms (BETA-13 baseline) | 78 ms; spikes to 195 ms |
| Intentional delay in Auto | 0 | 0 |
| CPU-to-CPU trade search per pick | median 2.5 ms, p95 10.8 ms, max 21 ms | identical code |
| Results grading for one team | under 1 ms | 1.4–5 ms |
| Results network | board ranks | board ranks, plus 1 snapshot read and 1 write |

### Where the time and pauses come from

These were present in V25.3 too:

- **Picks are saved one at a time.** Each pick waits for the save to be confirmed before the next pick (transaction integrity). That's about 257 × 80–150 ms, or roughly 25–40 s of a 7-round draft.
- **CPU-to-CPU trades cause the visible pauses.** There are about 26 per 7-round draft:
  - R1 3.1, R2 6.0, R3 5.2, R4 4.6, R5 4.3, R6 2.7, R7 0.1;
  - each one waits for the trade save and a trade-history refresh before the next pick, adding two backend round trips plus server trade processing;
  - which picks trade differs from draft to draft (the cadence is set per draft session), so two drafts can feel different.

### Optional speed-up (not prepared; needs owner approval)

For CPU-to-CPU trades in Auto, refresh the trade history in the background instead of waiting for it. That's about 26 fewer waits, roughly 2–3 s per 7-round draft. The trade save itself stays confirmed before the draft continues.

Not changed: Broadcast pacing, the trade cadence, and pick confirmation.

### Definitive end-to-end measurement

This needs a signed-in session. If the owner signs in to draft.lbhtshow.com in the in-app browser, a timed 7-round Auto Draft can be captured with per-request timings.

## B. Draft Recap readability (local candidate, not deployed)

Files changed:
- `frontend/src/components/p28/P28DraftRecap.jsx`
- `frontend/src/styles/p28-results.css`
- `frontend/src/pages/DraftResultsPreview.jsx` (dev-only fixture: `?coverage=partial`)
- `frontend/scripts/runV254CandidateRegression.mjs` (wording assertion)

### "Why this pick earned …"

- **Plain-language reasons per factor.** Each available factor shows a verdict (Excellent / Strong / Solid / Below par / Poor, in the grade colors) and a football sentence:
  - "Value pick: taken 12 spots after his No. 30 board ranking."
  - "Fills a priority need at OT."
  - "Reach: taken 15 spots ahead of …"
- **Missing scouting is summarized once.** One sentence replaces the three "Not available" factor boxes: *"LBHT scouting coverage of X isn't complete, so this grade is based on draft value, team need and positional value and is marked Provisional."*
- **Technical detail is optional.** Confidence %, observed weight, every factor score, the engine's original reason text and the weights moved into a collapsed **Grading details** section.

### Class section and "How this grade works"

- The class section now shows one coverage line, e.g. *"LBHT scouting reports cover 2 of your 7 picks. The others are graded on draft value, team need and positional value, and marked Provisional."*
- "How this grade works" now uses plain language. Evidence confidence, factor weights and the model version moved into **Technical details**.

### Text sizes

| Element | Before | After |
|---|---|---|
| Factor text | 11.5–12.5 px | 16 px |
| Summary | 13 px | 16 px |
| Method text | 15 px | 16 px |
| Mobile | — | one column; no horizontal overflow at 375 px |

### What stays the same

- Unchanged:
  - grades;
  - scores;
  - the engine and its reason strings;
  - stored snapshots;
  - exports.
- Preserved: college logos, grade colors and the desktop and mobile layouts.
- Original-model (V1) grades get no coverage line.

### Checks

- BETA-07E 77/82 and BETA-08 89/92: identical to the unmodified V25.5 baseline (same superseded wording checks fail).
- V25.4 candidate regression 12/12.
- Production build passes.
- Visually checked on the local preview at 1440 px and 375 px.

## C. Scouting contributor production workflow

Contributor pages are reached through these links:
- On the **home page**, next to Help & Tutorial in "Set up your mock draft".
- In the **Draft Room** header and More menu.

**Scouting Administration** (`/admin/scouting`) appears only for content administrators. **Contributor Workspace** (`/contributor/scouting`) appears only for designated contributors. The server enforces every permission; the links only show or hide navigation.

### Who can do what

| Role | How it is granted | Can |
|---|---|---|
| Content administrator | Render env `LBHT_CONTENT_ADMIN_USER_IDS` (falls back to `LBHT_PROMOTION_ADMIN_USER_IDS`) | Create organizations and analysts; link or revoke a member account; publish, unpublish, archive; return a submitted report with a note |
| Designated contributor | Any signed-in LBHT account linked by an administrator to an ACTIVE analyst in an ACTIVE organization (private-beta membership not required) | See only own reports; create, edit and submit; retract while awaiting review; withdraw own published report. Cannot publish, archive or feature |

### Administrator steps

1. Sign in at draft.lbhtshow.com. Open **Scouting Administration**.
2. Create the organization (**New organization**), then the analyst (**New analyst**).
3. Under **Analysts and member access**, paste the contributor's account ID into **Member account ID** and choose **Link account**. One account can be linked to only one analyst.
4. When a report is "Awaiting review", either:
   - **Publish** (requires publication permission), or
   - **Return for changes** with a **Note to the contributor**.
5. **Revoke access** removes the link immediately.

### Contributor steps

1. Sign in and open `/contributor/scouting`.
   - Before linking, the page shows **Become a scouting contributor** with the account ID and a **Copy ID** button. The contributor sends that ID to the administrator and reloads once it is linked.
   - After linking, the **Contributor Workspace** link appears on the home page and in the Draft Room.
2. **Contributor Studio → New report.** Search the LBHT prospect inventory (name, position or school, at least 2 letters). Only governed inventory prospects are offered.
3. Fill in the required sections: **Summary**, **Strengths** and **Development areas**. Title, grade and scale, film context, links and YouTube are optional; scale is required when a grade is given.
   - Then **Save draft**, or **Save and submit for review**. Submitting is refused until the required sections are complete.
4. Status moves to **Awaiting review**. **Retract to edit** returns it to Draft.
5. If returned, the status is **Returned for changes** with the **Editor's note** shown. **Show returned** filters to these. Edit, then **Save and resubmit**.
6. **Published** reports appear in Prospect Intelligence with the contributor's name and organization. **Withdraw** takes one's own report out of public view.

## D. Team-needs methodology: Baltimore (BAL)

Production code at `925e76b`; nothing changed.

### 1. Current BAL needs (War Room, also used by grading)

| Rank | Pos | Score | Label | Source |
|---|---|---|---|---|
| 1 | IOL | 100 | Critical | Maintained Ravens context (urgent, priority 10) |
| 2 | WR | 80 | High | Roster-derived |
| 3 | EDGE | 80 | High | Maintained (urgent 8) |
| 4 | DT | 80 | High | Maintained (urgent "DL" 8) |
| 5 | LB | 80 | High | Roster-derived |
| 6 | RB | 70 | Moderate | Roster-derived |
| 7 | TE | 70 | Moderate | Roster-derived |
| 8 | CB | 70 | Moderate | Maintained (urgent 7) |
| 9 | QB | 60 | Moderate | Roster-derived |
| 10 | **OT** | **53** | **Low** | **Maintained "future need" priority 7 × 7.5 = 52.5** |
| 11 | S | 30 | Depth | Maintained (future 4 × 7.5) |

### 2. Formulas and source files

**War Room and grading.** `resolveSportsTeamIntelligence` in `src/data/sportsIntelligence/SportsIntelligenceEngine.js`. For each of QB, RB, WR, TE, OT, IOL, EDGE, DT, LB, CB and S, the first available of these is used:

1. **Roster-derived score** (`src/engines/DerivedTeamNeedsEngine.js`), × 10.
   - Start at 5.
   - +2 if starter data exists but no starter.
   - Average group value: +2 if under 60; +1 if under 70.
   - Top player value: +1 if under 70; −2 if 90 or more; −1 if 84 or more.
   - Depth score: +1 if under 60; −1 if 80 or more.
   - Clamped to 1–10.
   - Group values come from `src/engines/NFLRosterIntelligenceEngine.js`:
     - depth = 0.65 × average + 8.75 × min(players, 4);
     - player values from `PlayerRosterEvaluationEngine.js` combine status, experience, snap usage, production and awards.
2. **Maintained team context** (`src/data/footballIntelligence/teamContext/ravensContext.js`): urgent priority × 10; future priority × 7.5.
3. **Transitional War Room list** (`src/components/draftV3/WarRoom/WarRoomData.js`).
4. Otherwise **Unavailable** (shown as 0; grading treats it as a neutral, disclosed assumption).

Labels: 90+ Critical, 75+ High, 60+ Moderate, then Low and Depth.

**Grading** reads the same rows through `TeamNeedEvidence.js`. It maps 0–100 → 40–98: linear to 70; 80 → 95. BAL OT 53 grades as "a depth need".

### 3–5. Inputs, evidence and freshness

- **Roster:** nflverse current regular-season roster and depth charts, all 2,596 rows `lastUpdated 2026-11-27`. BAL has 82 players.
- **Usage and production:** runtime indexes generated 2026-11-27.
- **Ravens context:** hand-maintained `snapshot: "pre_draft"`, `lastUpdated: 2026-06-19`, unchanged since the project baseline (2026-07-12). It is a static, judgment-based input, not verified against current roster data.
- **Not used anywhere in needs:**
  - contracts;
  - age, except through experience in player value;
  - injuries, beyond roster status (RES scores lower);
  - scheme;
  - succession planning, beyond the maintained "future" list.

### 6. Why OT is not Baltimore's top need

The roster feed labels every lineman `OL` and every defensive back `DB`. The needs engine expects OT, IOL, EDGE, CB and S, so all 18 BAL `OL` players are never evaluated. That includes Ronnie Stanley (LT, depth 1, 10 yrs) and Roger Rosengarten (RT, depth 1, 2 yrs).

With no roster-derived OT score, OT falls back to the Ravens context. That file lists OT only as a future need ("Long-term premium position planning", priority 7), giving 52.5 → 53, Low. The ranking therefore reflects a June hand-entry, not an evaluation of Baltimore's tackles.

### 7. Do all systems use the same needs? No

| System | Source used for BAL OT | Result |
|---|---|---|
| Team War Room | War Room needs above | OT 53, #10 |
| Draft grading (2.2.0) | Same rows (`TeamNeedEvidence`) | OT "a depth need" |
| CPU selection (`TeamFitEngine`) | `P28CurrentTeamContext` (2026 through Week 12, roster counts only, no OT key); then roster-derived; then a static fallback | OT need multiplier 1.00 (neutral) vs EDGE 1.14, IOL 1.18, DL 1.24, CB 1.10 |
| Trade intelligence (`MDSTradeIntelligenceEngine` `needPriority`) | Static War Room list (EDGE, CB, OT, WR) | OT is BAL's #3 need |

The CPU static fallback calls `getNeedMultiplier(position, "BAL")` with an abbreviation where the function expects a team object, so it always returns the league default. Other teams' CPU needs also read the per-team columns on the `teams` table (Ravens row: ot 5, iol 7, de 9, dt 9) when no maintained context exists.

### 8. League-wide limitations (all 32 teams)

- **Roster-derived needs exist only for QB, RB, WR, TE and LB.** 452 OL, 472 DB and 359 DL roster players never feed a need score.
  - DL is evaluated, but under "DL" while the War Room keys "DT", so it is discarded there.
- **OT need sources:**
  - Unavailable (0) for 21 teams;
  - transitional static for 10 (ARI, CLE, KC, LAR, MIA, NE, NO, SF, TEN, WAS);
  - maintained for BAL only.
- **Other positions with no source:** EDGE for 18 teams, CB for 9, S for 24, IOL for 17, DT for 15.
- Only Baltimore has a maintained team context.
- Four different need sources feed the War Room and grading, the CPU, and trades, so the same team can show different priorities in each.

**Implemented today:** everything above.

**Planned FIE capability (not active):**
- FIE team-fit and roster foundations (commits 017c330 → dd130fe on the dev branch);
- position-specific OT/IOL/EDGE/CB/S roster evaluation;
- one shared needs assessment.

These are research-side only and unchanged in production.

**No scores or methodology were changed.** Correcting the OL/DB mapping and unifying the four sources would change CPU picks and grades for every team, so it needs owner review first.

## E. Status

- V25.5 production is operational and unchanged.
- The B candidate is local and uncommitted, in `MDS-v255-claude`.
- Nothing deployed: no C1, C2, C3 or Package D.
