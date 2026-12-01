import { useMemo } from "react";
import DraftProspectIntelligenceWorkspace from "../draftOperations/DraftProspectIntelligenceWorkspace.jsx";
import { resolveSportsProspectIntelligence, resolveSportsTeamIntelligence } from "../../data/sportsIntelligence/SportsIntelligenceEngine.js";

export default function P28ProspectIntelligenceLoader({ player, team, currentPick, marketRank, marketProfile, queued = false, onToggleQueue, onClose, onPrevious, onNext, hasPrevious = false, hasNext = false }) {
  const intelligence = useMemo(() => resolveSportsProspectIntelligence(player), [player]);
  const teamIntelligence = useMemo(() => resolveSportsTeamIntelligence(team), [team]);
  return <DraftProspectIntelligenceWorkspace
    key={player?.applicationProspectRef || player?.canonicalRef || player?.id || player?.name}
    player={player} marketRank={marketRank} marketProfile={marketProfile}
    intelligence={intelligence}
    decisionContext={{
      teamAbbreviation: teamIntelligence?.abbreviation || null,
      teamName: team?.name || "Team",
      pickNumber: currentPick?.draft_pick?.pick_number,
      round: currentPick?.draft_pick?.round,
      topNeed: teamIntelligence?.needs?.sorted?.[0]?.position || "Pending",
      needs: teamIntelligence?.needs?.sorted || [],
      teamIntelligence,
      offense: teamIntelligence?.identity?.offensiveScheme || "Not yet established",
      defense: teamIntelligence?.identity?.defensiveScheme || "Not yet established",
      teamBuildingStyle: teamIntelligence?.identity?.teamBuildingStyle || "Not yet established",
      intelligenceStatus: teamIntelligence?.sourceClassification || "UNAVAILABLE",
    }}
    queued={queued}
    onToggleQueue={onToggleQueue}
    onClose={onClose}
    onPrevious={onPrevious}
    onNext={onNext}
    hasPrevious={hasPrevious}
    hasNext={hasNext}
  />;
}
