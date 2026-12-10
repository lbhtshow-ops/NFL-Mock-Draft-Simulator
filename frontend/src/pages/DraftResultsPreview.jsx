import P28DraftRecap from "../components/p28/P28DraftRecap.jsx";
import { draftResultsFixture } from "../data/footballIntelligence/fid/prospectDatabase/phase2B/sprint2B_5/index.js";
import { evaluateControlledTeamDraft } from "../engines/draftEvaluation/CanonicalDraftEvaluationEngine.js";
import { resolveTeamNeedEvidence } from "../engines/draftEvaluation/TeamNeedEvidence.js";

// V25.5: fixture board ranks vary around each slot (a fall, a reach, picks near expectation, one unranked prospect)
// so the visual fixture exercises every pick-grade state instead of grading every pick as a reach from rank 1.
const RANK_OFFSETS = [-6, 9, 0, -14, 3, null, -2];

export default function DraftResultsPreview() {
  const selections = draftResultsFixture.view?.history || [];
  const partialCoverage = new URLSearchParams(globalThis.location?.search || "").get("coverage") === "partial";
  const team = { id: "fixture-team-alpha", name: "Browns" };
  const longNameTeam = { id: "fixture-team-origin", name: "Washington Commanders" };
  const picks = selections.map((selection, index) => ({
    id: selection.selectionRef || `fixture-${index}`,
    draft_pick: { round: selection.round, pick_number: selection.overallPick },
    team,
    original_team: index === 0 ? longNameTeam : team,
    player: {
      name: index === 0 ? "Will Echoles-With-An-Extended-Prospect-Name" : selection.prospectDisplayName,
      position: selection.officialPosition,
      college: index === 0 ? "Ole Miss" : selection.program,
      rank: RANK_OFFSETS[index % RANK_OFFSETS.length] === null ? null : Math.max(1, selection.overallPick + RANK_OFFSETS[index % RANK_OFFSETS.length]),
      // V25.5.1: ?coverage=partial previews the common production case (most picks without an LBHT scouting report).
      gradingIntelligence: partialCoverage && index % 3 !== 1 ? undefined : { talent: { authorized: true, score: 94, confidence: 88, source: "isolated visual fixture" }, schemeRoleRoster: { authorized: true, score: 91, confidence: 84, source: "isolated visual fixture" } },
    },
  }));
  const boardRank = (player) => player?.rank ?? null;
  const evaluations = [evaluateControlledTeamDraft({ team, picks, getBoardRank: boardRank, draftYear: 2027, getAvailableAlternatives: () => picks.map((pick) => pick.player), getTeamNeeds: resolveTeamNeedEvidence })];

  return <>
    <div className="p28-fixture-badge">ISOLATED FIXTURE · NOT SAVED</div>
    <P28DraftRecap
      draft={{ name: "P28 results visual fixture", year: 2027 }}
      picks={picks}
      controlledTeams={[{ team }]}
      evaluations={evaluations}
      getBoardRank={boardRank}
      onNewDraft={() => {}}
      onExportCSV={() => {}}
      onExportJSON={() => {}}
      onExportPNG={() => {}}
      onShare={() => {}}
    />
  </>;
}
