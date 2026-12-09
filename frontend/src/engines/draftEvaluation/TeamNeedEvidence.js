import { resolveSportsTeamIntelligence } from "../../data/sportsIntelligence/SportsIntelligenceEngine.js";
import { normalizeTeamNeedRows } from "./CanonicalDraftEvaluationEngine.js";

// Team-specific need evidence for draft evaluation: the same team intelligence shown in the War Room "Needs" view.
export function resolveTeamNeedEvidence(team) {
  const intelligence = resolveSportsTeamIntelligence(team);
  return normalizeTeamNeedRows(intelligence?.abbreviation, intelligence?.needs?.sorted || []);
}
