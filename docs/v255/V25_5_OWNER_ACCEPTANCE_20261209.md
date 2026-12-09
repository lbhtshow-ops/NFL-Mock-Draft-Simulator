# V25.5 Owner Acceptance Package (2026-12-09)

Engine **`LBHT-DRAFT-EVALUATION-2.2.0-CANDIDATE`**: V5's 2.1.0 plus the acceptance calibration below. Nothing is deployed or committed.

## 1. Calibration changes since V5 (found while building the real-board examples)
The V5 calibration fixtures passed, but on the **real** 445-prospect board with **real** War Room team needs:
- the best possible provisional class reached only A (93.1);
- the worst reached only D- (62.0);
- even a perfect class with elite authorized talent stopped at 95.9.

Causes and corrections:

| Cause | Correction |
|---|---|
| Team need had a floor of 60 (a pick at a position the team does not need scored like a D-) | Need curve: 0 → 40, 70 → 82, priority needs (80+, War Room "High") → 95–98 |
| Reach penalty saturated at about 42 for any extreme reach | Reach scale widened (44/.6 → 56/.75). Moderate reaches move under 2 points; reaches of several rounds approach 30 |
| Positional value pulled every late-round pick toward 82 | The score states the position's value; the round sets how much it counts |
| *Calibration fixture bug:* elite-fit inputs used key `fit`; the contract key is `schemeRoleRoster` | Fixture corrected |
| *Reporting correction:* V5's "A+ and F are both reachable" check tested only the letter thresholds (97 → A+, 59 → F), not engine output | Replaced with engine-outcome checks |
| *UI bug:* the model-version regex lost its escapes, so the recap always said "the grading model in use at the time" | Fixed; the recap now reads "Graded with grading model 2.2"; verified in preview |

- Saved 1.0.0, 2.0.0 and 2.1.0 grades are preserved (`PRESERVED_VERSIONS`) and never recalculated.

**Regression:**

| Suite | Result |
|---|---|
| Calibration | 35/35 |
| V25.4 regression | 12/12 |
| BETA-13 | 61/61 |
| BETA-12 | 18/18 |
| BETA-13 reliability | 28/28 |
| Gate 5 trade | 21/21 |
| B4 trade feedback | PASS |
| Build | OK |
| Inventory diagnostics | PASS (§5) |

**Real-needs cohort** (32 teams × 3 kinds × 7 lengths):

| Kind | Median | Range |
|---|---|---|
| Strong | 92.8 | 87.9–94.7 |
| Average | 84.6 | 81.0–90.0 |
| Poor | 60.6 | 56.2–70.2 |

## 2. Real grading examples
- These use the real 2027 runtime board (MDS board order) and real War Room needs. The prospects are the real board entries closest to each scenario's target rank.
- Regenerate with `docs/v255/generate_grading_examples.mjs`.

### A (94.2) — Tennessee Titans: Exceptional — value at every slot, top needs first
_Each pick is a prospect who fell well past his board slot, at TEN's top needs in priority order._ Picks 93.9 · roster 96 · PROVISIONAL.
- 9. Zereoue Williams (OT, Utah; board #6) A- 90.2
- 41. Marquise Lightfoot (EDGE, Miami; board #21) A 94.2
- 73. Isaiah Sategna III (WR, Oklahoma; board #12) A 96.8
- 108. Eli Finley (TE, Louisiana Tech; board #42) A 96.8
- 146. Kam Robinson (LB, Virginia; board #87) A+ 97.1
- 185. Drew Mestemaker (QB, Oklahoma State; board #132) A 93.1
- 220. Brice Pollock (CB, Texas Tech; board #158) A- 92.6

### A (94.6) — Tennessee Titans: Historic haul — extreme falls at premium needs
_Every pick fell 30–140 slots and fills a top need. Only possible if the CPU board collapses._ Picks 94.4 · roster 96 · PROVISIONAL.
- 9. Zereoue Williams (OT, Utah; board #6) A- 90.2
- 41. Sebastian Cheeks (EDGE, Wisconsin; board #14) A 96.1
- 73. Isaiah Sategna III (WR, Oklahoma; board #12) A 96.8
- 108. Willie Rodriguez (TE, Kentucky; board #27) A 96.8
- 146. Cade Uluave (LB, BYU; board #39) A+ 97.2
- 185. DJ Lagway (QB, Baylor; board #109) A 94
- 220. Leonard Moore (CB, Notre Dame; board #129) A- 92.6

### B (86.4) — Tennessee Titans: Average — best available at slot
_Every pick is the board prospect closest to the slot, any position; fit is whatever falls._ Picks 86.3 · roster 87.3 · PROVISIONAL.
- 9. Austin Siereveld (IOL, Ohio State; board #9) B 83.4
- 41. Ian Moore (OT, Ohio State; board #41) B+ 89.2
- 73. Jayden Virgin-Morgan (EDGE, Boise State; board #73) B+ 89.1
- 108. Luke Hasz (TE, Ole Miss; board #108) B+ 88.2
- 146. Tae Johnson (S, Notre Dame; board #146) B 84.3
- 185. Kelley Jones (CB, Mississippi State; board #185) B 83.8
- 220. Adon Shuler (S, Notre Dame; board #220) B 84.3

> **Correction: the 79.4/C+ discrepancy (resolved before release).**
> - **What was wrong:** an earlier version of this example showed **C+ 79.4**, below the Average cohort range (81.0–90.0). That example forced a position at every pick, and at pick 73 the nearest RB on the real board was #115. The "at-slot" class therefore contained a 42-slot reach graded F 53.4.
> - **What was not wrong:** the engine and its letter bands (C+ = 77.0–79.9, B- from 80.0) are unchanged and consistent across the engine, the legacy engine and the UI.
> - **Fix:** the example now uses the true best available at each slot. The generator refuses to publish an "average" example with any pick more than 12 slots from its board rank, or with a score outside the Average cohort range.

### F (58.1) — Tennessee Titans: Poor — reaches at positions TEN does not need
_Reaches of 2–3x slot value at low needs._ Picks 58.4 · roster 56 · PROVISIONAL.
- 9. Nate Frazier (RB, Georgia; board #115) F 52.2
- 41. Dejuan Lane (S, Tennessee; board #107) F 52.6
- 73. Samson Okunlola (OG, Miami; board #178) F 50.6
- 108. Raleek Brown (RB, Texas; board #190) F 50.7
- 146. Tate Sandell (K, Oklahoma; board #86) A- 91.6
- 185. Will Karoll (P, Texas Tech; board #106) A- 91.6
- 220. Javien Toviano (S, LSU; board #424) F 49.5

### F (55.8) — Tennessee Titans: Failing — severe reaches, wrong positions
_First-round pick on the board's #120 RB, a kicker in round 2._ Picks 56.1 · roster 54 · PROVISIONAL.
- 9. Caden Durham (RB, LSU; board #116) F 52.2
- 41. Tate Sandell (K, Oklahoma; board #86) F 53.5
- 73. Kamari Wilson (S, West Virginia; board #325) F 50.9
- 108. Will Karoll (P, Texas Tech; board #106) B- 82.3
- 146. A'Marion Peterson (RB, UTSA; board #430) F 48.8

### A- (90.9) — New York Jets: Same picks, different team (team-specific)
_Same profile as the TEN exceptional class; NYJ need OT 0, EDGE 20._ Picks 91.4 · roster 87.3 · PROVISIONAL.
- 9. Zereoue Williams (OT, Utah; board #6) B 85.5
- 41. Marquise Lightfoot (EDGE, Miami; board #21) B+ 89.5
- 73. Isaiah Sategna III (WR, Oklahoma; board #12) A 96.8
- 108. Eli Finley (TE, Louisiana Tech; board #42) A 96.8
- 146. Kam Robinson (LB, Virginia; board #87) A+ 97.1
- 185. Drew Mestemaker (QB, Oklahoma State; board #132) A- 91.2
- 220. Brice Pollock (CB, Texas Tech; board #158) A- 92.6

### A+ (engine outcome, illustrative inputs)
- A+ requires **authorized** talent evidence. None exists yet, so no real class can show A+ today.
- With illustrative authorized inputs (talent 99, fit 98) at TEN's priority needs, the engine produces **A+ (97.5, SUPPORTED)**.
- The same talent at mostly moderate needs scores 97.1: need still counts.
- The calibration suite asserts both results; they come from the engine, not from the letter scale.

## 3. The remaining Provisional limitation
- Every live pick is **Provisional**: talent, scheme/role fit and opportunity cost (45% of a pick's weight) are unavailable, because no FIE talent evaluation has been authorized.
- The grade then rests on observed draft value, team need and positional value. Coverage and confidence say so, and the UI badge says "Provisional".
- Talent is never inferred from board rank.
- **Effect:**
  - The top band for provisional classes is A (observed maximum 94.7).
  - A+ needs verified talent.
  - Two players at the same slot and need grade the same even if one is clearly better.
- **Resolution path:**
  1. The FIE produces V4-methodology talent evaluations with separate **quality** and **confidence**.
  2. The owner authorizes them: the `authorized: true` flag in `ProspectGradingIntelligence`.
  3. The engine uses them automatically: picks become SUPPORTED, opportunity cost is computed against authorized alternatives, and saved grades are unaffected.
- No engine change is needed. The pipeline is the dependency (Priority 2/3).

## 4. Durable snapshots, ownership, validation, history (verified; evidence reused)
- `draft_evaluation_snapshots` (migration `e3a9c5d7f1b8`): **13/13** on disposable Postgres 17.
  - Anonymous requests get 401; non-owners get 404 for both read and write.
  - The server recomputes the selection fingerprint, so a fabricated fingerprint gets 409.
  - An unknown version gets 422; an oversized payload gets 413.
  - First write wins: a later model can't overwrite a stored grade.
  - Different trade inputs create a separate snapshot.
  - A restart hides old snapshots but keeps them as history.
  - RLS is on, and the Data API roles are revoked.
- The new version 2.2.0 needs no backend change: the server accepts any `LBHT-DRAFT-EVALUATION-x.y.z[-TAG]`.

## 5. Migration ordering (rehearsed)
- **Order:** `c6e8a0b2d4f6` → **`e3a9c5d7f1b8`** (V25.5, ships first) → **`d7f1b3c5e9a2`** (FIE delivery, Package D).
- **When Package D is merged after V25.5:** in `alembic/versions/d7f1b3c5e9a2_*.py`, set `down_revision = "e3a9c5d7f1b8"` and update the docstring's "down:" line.
- **Rehearsal (disposable Postgres 17):** single head `d7f1b3c5e9a2`. All three new tables have RLS on and anon cannot SELECT. Downgrade to `c6e8a0b2d4f6` and upgrade back both pass.
- **If Package D ships first instead:** apply the mirror change: `e3a9c5d7f1b8.down_revision = "d7f1b3c5e9a2"`.

## 6. Indiana/Wisconsin finding: not release-blocking
- `runApplicationProspectInventoryDiagnostics.mjs` failed only on `qualifiedExpansionMaterialized`. That check pinned `dynamicCount === 108`, written before the four BETA-13 Gate 5 additions (108 + 4 = 112). The pin is updated, and the diagnostic now passes.
- The Indiana/Wisconsin item is a documented, already-applied correction:
  - Carter Smith (QB, `…:source-315`): the source said Indiana, official verification says Wisconsin.
  - The `AUTHORITATIVE_CORRECTION_APPLIED` finding is recorded, and the runtime shows Wisconsin.
- No data or release impact.

## 7. Elijah Green and Jalyn Crawford (Package C), ready for owner authorization
- **Rehearsal on V57:** 445 → 447. The existing 445 rows are hash-identical, the saved draft is preserved, and a re-run is idempotent.
- **To authorize:** in `frontend/data/fie-phase3-inventory-additions.json`, set:
  - `"authorizationStatus": "OWNER_AUTHORIZED"`
  - `"ownerAuthorization": {"authorizedBy": "<owner>", "authorizedAt": "<ISO timestamp>"}`
- Then follow `RELEASE_AND_OPERATIONS_PROCEDURES.md` §2: back up, then inspect, then apply with the confirmation phrase, then deploy.

## 8. Contributor acceptance instructions
- See `docs/v255/SCOUTING_CONTRIBUTOR_WORKFLOW_ACCEPTANCE_AND_GUIDE.md`.
- It covers:
  - the owner's one-time setup, review queue and revocation;
  - a 10-minute live acceptance script;
  - contributor instructions.
- Backend acceptance: 34/34.
