import P28DraftRecap from "../components/p28/P28DraftRecap.jsx";
import { draftResultsFixture } from "../data/footballIntelligence/fid/prospectDatabase/phase2B/sprint2B_5/index.js";
import { evaluateControlledTeamDraft } from "../engines/draftEvaluation/CanonicalDraftEvaluationEngine.js";
import { resolveTeamNeedEvidence } from "../engines/draftEvaluation/TeamNeedEvidence.js";

// V25.5: fixture board ranks vary around each slot (a fall, a reach, picks near expectation, one unranked prospect)
// so the visual fixture exercises every pick-grade state instead of grading every pick as a reach from rank 1.
const RANK_OFFSETS = [-6, 9, 0, -14, 3, null, -2];

// ?class=full: a seven-pick class of real 2027 prospects (slot, board rank), for reviewing the full-class layout.
const FULL_CLASS = [
  [6, 1, "Xavier Gilliam", "DL", "Tennessee", 8], [39, 2, "Will Heldt", "EDGE", "Clemson", 40], [70, 3, "Amare Thomas", "WR", "Houston", 75],
  [107, 4, "Ty Benefield", "S", "LSU", 45], [139, 5, "Nyck Harbor", "WR", "South Carolina", 146], [144, 5, "Julian Sayin", "QB", "Ohio State", 140],
  [190, 6, "DJ Hicks", "DT", "Texas A&M", 189],
].map(([overallPick, round, prospectDisplayName, officialPosition, program, rank]) => ({ overallPick, round, prospectDisplayName, officialPosition, program, rank, selectionRef: `full-${overallPick}` }));

export default function DraftResultsPreview() {
  const fullClass = new URLSearchParams(globalThis.location?.search || "").get("class") === "full";
  const selections = fullClass ? FULL_CLASS : draftResultsFixture.view?.history || [];
  const partialCoverage = new URLSearchParams(globalThis.location?.search || "").get("coverage") === "partial";
  const team = { id: "fixture-team-alpha", name: "Browns" };
  const longNameTeam = { id: "fixture-team-origin", name: "Washington Commanders" };
  const picks = selections.map((selection, index) => ({
    id: selection.selectionRef || `fixture-${index}`,
    draft_pick: { round: selection.round, pick_number: selection.overallPick },
    team,
    original_team: index === 0 && !fullClass ? longNameTeam : team,
    player: {
      name: index === 0 && !fullClass ? "Will Echoles-With-An-Extended-Prospect-Name" : selection.prospectDisplayName,
      position: selection.officialPosition,
      college: index === 0 && !fullClass ? "Ole Miss" : selection.program,
      rank: fullClass ? selection.rank : RANK_OFFSETS[index % RANK_OFFSETS.length] === null ? null : Math.max(1, selection.overallPick + RANK_OFFSETS[index % RANK_OFFSETS.length]),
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
