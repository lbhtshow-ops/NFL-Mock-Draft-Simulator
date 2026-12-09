# V25.5 Draft Grading Completion (Priority A1–A4)

Date: 2026-12-09 · Worktree: `MDS-v255-claude` (detached at `d021e79`, the V57 head) · Status: **release candidate, not deployed, not committed**

## Base
- Inherits Codex V25.4 (`codex/v25.4-results` @ `156118d`, left untouched): `LBHT-DRAFT-EVALUATION-2.0.0-CANDIDATE`. The owner-authorized weights are kept: pick 30/30/15/10/10/5 and class 70/15/10/5.
- The V57 canonical draft order is unchanged; no V25.4 or V25.5 file overlaps the V57 delta.
- New engine version: `LBHT-DRAFT-EVALUATION-2.1.0-CANDIDATE`.

## A1 Pick grading
- **Draft value** is log-scaled market value of the slot against the board rank, on the pinned MDS trade chart.
  - Reaches fall steeply: a severe first-round reach scores under 60.
  - Falls rise gently.
  - A missing rank gives the neutral expected score. It is marked *assumed*, excluded from coverage, and makes the pick **Provisional**.
- **Team need** comes from War Room team intelligence (`resolveSportsTeamIntelligence(team).needs.sorted`). The flat P28 context was not used because it is uniform.
  - Missing need is neutral, assumed and disclosed.
- **Positional value** is scaled by round investment (rounds 1 to 7).
- **Talent, scheme fit and opportunity cost** are used only from authorized FIE evaluations (`ProspectGradingIntelligence`). Consensus rank is never used as a talent substitute.
- **Status:** a pick is SUPPORTED only with authorized talent and observed value and need; otherwise PROVISIONAL. The UI shows a badge, and each assumed factor is labelled “(assumed)”.
- **Production reality:** 0 authorized talent records exist, so every live pick is Provisional. This is by design: no numerical talent grades are published.

## A2 Class grading
- No quotas or curve; letter thresholds are unchanged.
- Roster construction is scored for classes of 3 or more picks that have need evidence: top needs addressed by round 4, early picks at low-value positions, and duplicated early positions.
- Capital-weighted pick quality uses weights of `V(slot)^0.3`.
- Calibration (`scripts/runV255GradingCalibration.mjs`, 31/31 PASS):

| Scenario | Result |
|---|---|
| Exceptional class | A (93) |
| Value at needs | A- or better |
| Average | B- (82.4) |
| Severe reaches | D- (60.1) |
| Poor roster construction | construction under 60; class below average |
| Team-specific | TEN 87.7 vs NYJ 78.8 for the same picks |

  - A+ and F are both reachable.
- Real-needs cohort (32 teams × 3 kinds × 7 lengths):
  - strong: median 91.5;
  - average: median 84.1;
  - poor: median 65.2.

## A3 Trades
- **Valuation:**
  - Draft-time values are reconstructed from server-persisted slot facts (round, pick, year) using the pinned `MDS-TRADE-VALUE-CHART-2025-V1`, with a 0.75 discount on future years.
  - The chart moved unchanged to `engines/tradeIntelligence/MDSTradeValueChart.js`: 0 differences across 262 positions.
  - Client-supplied values are never trusted.
- **Scoring:**
  - The value ratio is capped at ±35%. A larger gain is flagged as an anomaly and disclosed (anti-exploitation).
  - Rationale adjusts the score by ±4 depending on how the acquired picks were used.
  - Trades are weighted by the capital involved.
  - Future capital gained or spent is scored.
  - Missing slot facts give `VALUATION_INCOMPLETE`, not a neutral 80.
- **Organizational context:** summarized, not scored (open item).
- **Grade preservation:**
  - `PRESERVED_VERSIONS` keeps V1, 2.0.0 and 2.1.0.
  - **New durable store:** migration `e3a9c5d7f1b8` adds `draft_evaluation_snapshots` (insert-only, first write wins, RLS on, Data API roles revoked, fails closed).
  - API: `GET/POST /mock_drafts/{id}/evaluation-snapshot`, restricted to the owner or an administrator.
  - The server recomputes the selection fingerprint, so a grade can't be attached to selections that never happened.
  - `Results.jsx` reads the server snapshot first, then the local one, then computes. It records the first result and adopts the server's copy if one already exists.
  - Shared recaps keep the local path.
  - Rehearsal on a disposable Postgres 17: **13/13 PASS**.
    - Owner isolation: anonymous 401; non-owner 404 for both read and write.
    - A fabricated fingerprint gets 409; an unknown version gets 422; an oversized payload gets 413.
    - A newer model cannot overwrite a stored grade.
    - Different trade inputs create a separate snapshot.
    - A restart hides old snapshots but keeps them as history.
  - Downgrade and upgrade round trip: OK.
  - **Sequencing:** FIE delivery migration `d7f1b3c5e9a2` also has parent `c6e8a0b2d4f6`. Whichever ships second needs a one-line `down_revision` re-parent.

## A4 Draft Results UI
- Verified at `/__dev/draft-results-preview` (an isolated fixture, never saved) on desktop and at 430, 390 and 360 px:
  - no page or card horizontal overflow;
  - the long hyphenated name wraps;
  - the Ole Miss logo loads (0 broken images);
  - the acquired-from indicator shows;
  - expandable explanations show six factors, with the status and evidence confidence in the summary;
  - the “Fully supported” or “Provisional” badge shows;
  - the line naming the model version that produced the grade shows.
- Approved layout preserved: only additive badges, text and styles were changed.

## Regression
| Suite | Result |
|---|---|
| V25.5 calibration | 31/31 |
| V25.4 regression (updated for 2.1.0) | 12/12 |
| BETA-13 | 61/61 |
| BETA-12 | 18/18 |
| BETA-13 draft reliability | 28/28 |
| Gate 5 trade polish | 21/21 |
| B4 trade feedback | PASS |
| Vite build | OK (714 modules) |

- BETA-12 now reads the shared chart module and checks that Draft.jsx still uses it.
- The BETA-13 regex now accepts CRLF.
- `runV254DraftResultsAudit.mjs` is superseded (it asserted the V1 defects) and kept as the record of those gaps.

## Not done or owner decisions
1. Release approval for engine 2.1.0, the UI, and migration `e3a9c5d7f1b8` (production DB change; owner-run).
2. Authorized FIE talent and fit evaluations are required before any pick can be “Fully supported” in production.
3. Organizational-context scoring of trades.
4. Migration chain ordering with `d7f1b3c5e9a2`.
