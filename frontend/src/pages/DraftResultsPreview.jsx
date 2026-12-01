import P28DraftRecap from "../components/p28/P28DraftRecap.jsx";
import { draftResultsFixture } from "../data/footballIntelligence/fid/prospectDatabase/phase2B/sprint2B_5/index.js";

export default function DraftResultsPreview() {
  const selections = draftResultsFixture.view?.history || [];
  const team = { id: "fixture-team-alpha", name: "Browns" };
  const picks = selections.map((selection, index) => ({
    id: selection.selectionRef || `fixture-${index}`,
    draft_pick: { round: selection.round, pick_number: selection.overallPick },
    team,
    original_team: team,
    player: {
      name: selection.prospectDisplayName,
      position: selection.officialPosition,
      college: selection.program,
      rank: null,
    },
  }));

  return <>
    <div className="p28-fixture-badge">ISOLATED FIXTURE · NOT SAVED</div>
    <P28DraftRecap
      draft={{ name: "P28 results visual fixture", year: 2027 }}
      picks={picks}
      controlledTeams={[{ team }]}
      onNewDraft={() => {}}
      onExportCSV={() => {}}
      onExportJSON={() => {}}
      onExportPNG={() => {}}
      onShare={() => {}}
    />
  </>;
}
