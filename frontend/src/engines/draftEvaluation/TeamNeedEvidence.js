import { resolveSportsTeamIntelligence } from "../../data/sportsIntelligence/SportsIntelligenceEngine.js";
import { normalizeTeamNeedRows } from "./CanonicalDraftEvaluationEngine.js";

// Team-specific need evidence for draft evaluation (grading model 2.2): the team intelligence the War Room "Needs" view
// showed when 2.2 was approved. Grade inputs stay pinned to it: the public team needs (2026-12) feed the War Room and CPU
// teams but not 2.2 grades, so a draft graded today gets the same 2.2 grade it would have had before that change.
export function resolveTeamNeedEvidence(team) {
  const intelligence = resolveSportsTeamIntelligence(team, { publicNeeds: false });
  return normalizeTeamNeedRows(intelligence?.abbreviation, intelligence?.needs?.sorted || []);
}
