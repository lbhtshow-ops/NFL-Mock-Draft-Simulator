import {
  listNFLTeamOrganizationalEvidenceInputs2026,
  getNFLTeamOrganizationalEvidenceRegistry2026Coverage,
} from "../../data/footballIntelligence/nfl/teamOrganization/2026/NFLTeamOrganizationalEvidenceRegistry2026.js";
import { resolveNFLTeamOrganizationalKnowledge } from "../teamIntelligence/context/organization/NFLTeamOrganizationalKnowledgeService.js";
import { evaluateNFLTeamContext } from "../teamIntelligence/context/NFLTeamContextIntelligenceService.js";

export const NFL_TEAM_ORGANIZATIONAL_VALIDATION_CLOSURE_2026_VERSION =
  "FIE-NFL-TEAM-ORGANIZATIONAL-VALIDATION-CLOSURE-2026-1.0.0";

const records = listNFLTeamOrganizationalEvidenceInputs2026();
const coverage = getNFLTeamOrganizationalEvidenceRegistry2026Coverage();
const results = records.map((record) => resolveNFLTeamOrganizationalKnowledge({
  team: record.team, season: 2026, asOf: record.asOf,
}));
const byTeam = new Map(results.map((r) => [r.team, r]));
const all = (fn) => results.every(fn);
const roleGroupEntries = results.flatMap((r) => Object.values(r.organization.roleGroups || {}).flat());

const scoringIsNull = (r) => {
  const s = r.organization?.scoring || {};
  return s.organizationalStrength === null && s.decisionQuality === null && s.draftAdjustment === null;
};
const hasPrimary = (r) => r.organization.observations.some((e) =>
  ["OFFICIAL_CLUB", "NFL_LEAGUE", "PRIMARY_SOURCE"].includes(e.sourceType));
const sourcesValid = (r) => r.organization.observations.every((e) =>
  typeof e.sourceId === "string" && e.sourceId.trim() &&
  typeof e.sourceType === "string" && e.sourceType.trim());
const factsEffective = (r) => {
  const anchor = r.asOf ? Date.parse(r.asOf) : null;
  return r.organization.decisionMakers.every((e) => {
    if (anchor == null || Number.isNaN(anchor)) return e.effectiveTo == null;
    const from = e.effectiveFrom ? Date.parse(e.effectiveFrom) : null;
    const to = e.effectiveTo ? Date.parse(e.effectiveTo) : null;
    if (from != null && !Number.isNaN(from) && from > anchor) return false;
    if (to != null && !Number.isNaN(to) && to <= anchor) return false;
    return true;
  });
};
const deduped = (r) => {
  const keys = r.organization.decisionMakers.map((e) =>
    `${e.role}::${String(e.displayName || "").trim().toLowerCase()}`);
  return keys.length === new Set(keys).size;
};

const contextProbe = evaluateNFLTeamContext({team:"BAL",season:2026,asOf:"2026-09-05",observations:[]});
const cin=byTeam.get("CIN"), ne=byTeam.get("NE"), gb=byTeam.get("GB"), atl=byTeam.get("ATL");
const sea=byTeam.get("SEA"), min=byTeam.get("MIN"), phi=byTeam.get("PHI");
const unsupported=resolveNFLTeamOrganizationalKnowledge({team:"BAL",season:2025,asOf:"2026-09-05"});
const unknown=resolveNFLTeamOrganizationalKnowledge({team:"NOT_A_TEAM",season:2026,asOf:"2026-09-05"});

const checks = {
  closure_version: NFL_TEAM_ORGANIZATIONAL_VALIDATION_CLOSURE_2026_VERSION.endsWith("1.0.0"),
  registry_32_teams: coverage.teamCount===32,
  registry_32_enriched: coverage.enrichedTeamCount===32,
  registry_five_waves: coverage.waveCount===5,
  records_32: records.length===32,
  unique_teams: new Set(records.map((r)=>r.team)).size===32,
  all_resolved: all((r)=>r.resolver.resolved===true),
  all_available: all((r)=>r.evidenceStatus==="AVAILABLE"),
  all_2026: all((r)=>r.season===2026),
  all_have_observations: all((r)=>r.organization.observations.length>0),
  all_have_primary_evidence: all(hasPrimary),
  all_sources_valid: all(sourcesValid),
  all_decision_makers_effective: all(factsEffective),
  all_decision_makers_deduped: all(deduped),
  all_scoring_null: all(scoringIsNull),
  no_win_probability_surface: all((r)=>!("winProbability" in r.organization)),
  no_spread_surface: all((r)=>!("spread" in r.organization)),
  no_pick_surface: all((r)=>!("pick" in r.organization)),
  no_prospect_grade_surface: all((r)=>!("prospectGrade" in r.organization)),
  all_outputs_frozen: all((r)=>Object.isFrozen(r)&&Object.isFrozen(r.organization)),
  all_leadership_frozen: all((r)=>Object.isFrozen(r.organization.leadership)),
  all_role_groups_frozen: all((r)=>Object.isFrozen(r.organization.roleGroups)),
  all_decision_makers_frozen: all((r)=>Object.isFrozen(r.organization.decisionMakers)),
  role_group_entries_frozen: roleGroupEntries.length>0&&roleGroupEntries.every(Object.isFrozen),
  raw_observations_preserved: all((r)=>r.organization.observations.length===r.resolver.observationCount),
  cin_no_canonical_gm: cin?.organization.leadership.generalManager===null,
  cin_tobin_personnel: (cin?.organization.roleGroups.PLAYER_PERSONNEL_EXECUTIVE||[]).some((x)=>x.displayName==="Duke Tobin"),
  cin_three_agms: (cin?.organization.roleGroups.ASSISTANT_GENERAL_MANAGER||[]).length===3,
  ne_no_canonical_gm: ne?.organization.leadership.generalManager===null,
  ne_wolf_personnel: (ne?.organization.roleGroups.PLAYER_PERSONNEL_EXECUTIVE||[]).some((x)=>x.displayName==="Eliot Wolf"),
  gb_no_principal_owner: gb?.organization.leadership.principalOwner===null,
  gb_has_chairman: Boolean(gb?.organization.leadership.chairman),
  atl_pfo_and_gm: Boolean(atl?.organization.leadership.presidentFootballOperations)&&Boolean(atl?.organization.leadership.generalManager),
  sea_owner_present: Boolean(sea?.organization.leadership.principalOwner),
  sea_two_agms: (sea?.organization.roleGroups.ASSISTANT_GENERAL_MANAGER||[]).length===2,
  min_two_agms: (min?.organization.roleGroups.ASSISTANT_GENERAL_MANAGER||[]).length===2,
  phi_two_agms: (phi?.organization.roleGroups.ASSISTANT_GENERAL_MANAGER||[]).length===2,
  unsupported_season_unresolved: unsupported.resolver.resolved===false&&unsupported.evidenceStatus==="UNAVAILABLE",
  unknown_team_unresolved: unknown.resolver.resolved===false&&unknown.evidenceStatus==="UNAVAILABLE",
  context_org_additive: Boolean(contextProbe.organization)&&contextProbe.organization.team==="BAL",
  context_version_preserved: contextProbe.contextVersion==="FIE-NFL-TEAM-CONTEXT-1.0.0",
  context_coaching_present: Boolean(contextProbe.coaching),
  context_scheme_present: Boolean(contextProbe.scheme),
  context_org_no_scoring: scoringIsNull(contextProbe.organization),
  context_no_win_probability: !("winProbability" in contextProbe.organization.organization),
  resolver_version_present: all((r)=>typeof r.resolver.resolverVersion==="string"&&r.resolver.resolverVersion.length>0),
  registry_version_present: all((r)=>typeof r.resolver.registryVersion==="string"&&r.resolver.registryVersion.length>0),
  provenance_present: all((r)=>r.provenance&&Array.isArray(r.provenance.sourceIds)&&r.provenance.sourceIds.length>0),
  freshness_present: all((r)=>r.freshness&&"latestVerifiedAt" in r.freshness),
};
const failures=Object.entries(checks).filter(([,ok])=>!ok).map(([name])=>name);
const report={suite:"NFL Team Organizational Validation / Closure 2026",version:NFL_TEAM_ORGANIZATIONAL_VALIDATION_CLOSURE_2026_VERSION,status:failures.length?"FAIL":"PASS",passed:Object.values(checks).filter(Boolean).length,failed:failures.length,checks,failures};
console.log(JSON.stringify(report,null,2));
if(failures.length) process.exitCode=1;
