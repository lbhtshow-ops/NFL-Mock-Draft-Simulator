import assert from "node:assert/strict";

import {
  NFL_TEAM_COACHING_STAFF_EVIDENCE_REGISTRY_2026_VERSION,
  getNFLTeamCoachingStaffEvidenceInput2026,
  listNFLTeamCoachingStaffEvidenceTeams2026,
} from "../../data/footballIntelligence/nfl/teamCoaching/2026/NFLTeamCoachingStaffEvidenceRegistry2026.js";

import {
  createNFLTeamCoachingSchemeEvidence,
} from "../teamIntelligence/context/NFLTeamCoachingSchemeEvidenceContract.js";

import {
  synthesizeNFLTeamCoachingIntelligence,
} from "../teamIntelligence/context/NFLTeamCoachingIntelligence.js";

import {
  evaluateNFLTeamContext,
} from "../teamIntelligence/context/NFLTeamContextIntelligenceService.js";

const VERSION = "FIE-NFL-TEAM-COACHING-COVERAGE-GATE-2026-1.0.0";

const TEAM_CODES = Object.freeze([
  "ARI","ATL","BAL","BUF","CAR","CHI","CIN","CLE",
  "DAL","DEN","DET","GB","HOU","IND","JAX","KC",
  "LAC","LAR","LV","MIA","MIN","NE","NO","NYG",
  "NYJ","PHI","PIT","SEA","SF","TB","TEN","WAS",
]);

const checks = {};
const failures = [];
const check = (name, condition, details = null) => {
  const ok = Boolean(condition);
  checks[name] = ok;
  if (!ok) failures.push({ name, details });
  return ok;
};

const isText = (value) => typeof value === "string" && value.trim().length > 0;
const hasPositionRole = (staff) =>
  staff.some((entry) =>
    /QUARTERBACKS_COACH|RUNNING_BACKS_COACH|WIDE_RECEIVERS_COACH|TIGHT_ENDS_COACH|OFFENSIVE_LINE_COACH|DEFENSIVE_LINE_COACH|LINEBACKERS_COACH|OUTSIDE_LINEBACKERS_COACH|INSIDE_LINEBACKERS_COACH|DEFENSIVE_BACKS_COACH|SECONDARY_COACH/.test(entry.role || "")
  );

const registryTeams = listNFLTeamCoachingStaffEvidenceTeams2026();

check(
  "registry_version",
  NFL_TEAM_COACHING_STAFF_EVIDENCE_REGISTRY_2026_VERSION ===
    "FIE-NFL-TEAM-COACHING-STAFF-EVIDENCE-REGISTRY-2026-1.4.0",
  NFL_TEAM_COACHING_STAFF_EVIDENCE_REGISTRY_2026_VERSION
);
check("registry_exactly_32", registryTeams.length === 32, registryTeams);
check("registry_unique_32", new Set(registryTeams).size === 32, registryTeams);
check(
  "registry_exact_team_set",
  TEAM_CODES.every((team) => registryTeams.includes(team)) &&
    registryTeams.every((team) => TEAM_CODES.includes(team)),
  registryTeams
);

let totalStaff = 0;
const coverage = {};

for (const team of TEAM_CODES) {
  const input = getNFLTeamCoachingStaffEvidenceInput2026({
    team,
    season: 2026,
    asOf: "2026-09-07",
  });

  const evidence = createNFLTeamCoachingSchemeEvidence(input);
  const intel = synthesizeNFLTeamCoachingIntelligence(evidence);
  const context = evaluateNFLTeamContext({
    team,
    season: 2026,
    asOf: "2026-09-07",
    observations: [],
  });

  const observations = Array.isArray(input.observations) ? input.observations : [];
  const staff = Array.isArray(intel.staff) ? intel.staff : [];
  totalStaff += staff.length;

  coverage[team] = {
    inputStatus: input.status,
    evidenceStatus: evidence.status,
    intelligenceStatus: intel.status,
    contextEvidenceStatus: context.evidenceStatus,
    staffCount: staff.length,
    roleGroupCount: intel.roleGroups ? Object.keys(intel.roleGroups).length : 0,
    headCoach: intel.identity?.headCoach ?? null,
    offensiveCoordinator: intel.identity?.offensiveCoordinator ?? null,
    defensiveCoordinator: intel.identity?.defensiveCoordinator ?? null,
    specialTeamsCoordinator: intel.identity?.specialTeamsCoordinator ?? null,
  };

  check(`${team}_registry_available`, input.status === "AVAILABLE", coverage[team]);
  check(`${team}_registry_staff_volume`, observations.length >= 20, coverage[team]);
  check(
    `${team}_registry_all_fact`,
    observations.every((entry) => entry.classification === "FACT"),
    coverage[team]
  );
  check(
    `${team}_registry_official_club_only`,
    observations.every((entry) => entry.sourceType === "OFFICIAL_CLUB"),
    coverage[team]
  );
  check(
    `${team}_registry_provenance_complete`,
    observations.every(
      (entry) =>
        isText(entry.sourceId) &&
        isText(entry.sourceLabel) &&
        isText(entry.sourceUri) &&
        isText(entry.verifiedAt) &&
        isText(entry.observedAt) &&
        isText(entry.effectiveFrom) &&
        entry.confidence === 1
    ),
    coverage[team]
  );
  check(
    `${team}_registry_staff_fields_complete`,
    observations.every(
      (entry) =>
        isText(entry.displayName) &&
        isText(entry.title) &&
        isText(entry.role) &&
        isText(entry.subject)
    ),
    coverage[team]
  );

  check(`${team}_evidence_available`, evidence.status === "AVAILABLE", coverage[team]);
  check(
    `${team}_evidence_contract_version`,
    evidence.contractVersion === "FIE-NFL-TEAM-COACHING-SCHEME-EVIDENCE-1.1.0",
    evidence.contractVersion
  );
  check(
    `${team}_evidence_provenance`,
    Array.isArray(evidence.provenance?.sourceIds) &&
      evidence.provenance.sourceIds.length > 0,
    evidence.provenance
  );
  check(
    `${team}_evidence_freshness`,
    evidence.freshness && isText(evidence.freshness.latestVerifiedAt),
    evidence.freshness
  );

  check(`${team}_intelligence_available`, intel.status === "AVAILABLE", coverage[team]);
  check(
    `${team}_intelligence_version`,
    intel.intelligenceVersion === "FIE-NFL-TEAM-COACHING-INTELLIGENCE-1.1.0",
    intel.intelligenceVersion
  );
  check(`${team}_staff_count_preserved`, staff.length === observations.length, coverage[team]);
  check(`${team}_role_groups_populated`, Object.keys(intel.roleGroups || {}).length >= 8, coverage[team]);
  check(`${team}_head_coach_present`, isText(intel.identity?.headCoach), coverage[team]);
  check(`${team}_offensive_coordinator_present`, isText(intel.identity?.offensiveCoordinator), coverage[team]);
  check(`${team}_special_teams_present`, isText(intel.identity?.specialTeamsCoordinator), coverage[team]);

  if (team === "TB") {
    check(`${team}_defensive_coordinator_not_fabricated`, intel.identity?.defensiveCoordinator == null, coverage[team]);
  } else {
    check(`${team}_defensive_coordinator_present`, isText(intel.identity?.defensiveCoordinator), coverage[team]);
  }

  check(`${team}_position_coach_coverage`, hasPositionRole(staff), coverage[team]);
  check(
    `${team}_exact_titles_preserved`,
    staff.every((entry) => isText(entry.title) && isText(entry.displayName)),
    coverage[team]
  );
  check(
    `${team}_staff_provenance_preserved`,
    staff.every(
      (entry) =>
        entry.sourceType === "OFFICIAL_CLUB" &&
        isText(entry.sourceId) &&
        isText(entry.verifiedAt) &&
        isText(entry.effectiveFrom)
    ),
    coverage[team]
  );
  check(`${team}_no_strength_score`, intel.strengthScore === null, coverage[team]);
  check(`${team}_no_adjustment`, intel.adjustment === null, coverage[team]);
  check(
    `${team}_intelligence_frozen`,
    Object.isFrozen(intel) &&
      Object.isFrozen(intel.staff) &&
      Object.isFrozen(intel.roleGroups),
    coverage[team]
  );

  check(`${team}_context_available`, context.evidenceStatus === "AVAILABLE", coverage[team]);
  check(`${team}_context_coaching_available`, context.coaching?.status === "AVAILABLE", coverage[team]);
  check(
    `${team}_context_staff_preserved`,
    context.coaching?.staff?.length === staff.length,
    coverage[team]
  );
  check(
    `${team}_context_no_numeric_adjustment`,
    context.coaching?.strengthScore === null &&
      context.coaching?.adjustment === null,
    coverage[team]
  );
  check(
    `${team}_context_no_win_probability_surface`,
    !("winProbability" in context),
    coverage[team]
  );
  check(
    `${team}_context_provenance_present`,
    Array.isArray(context.provenance?.sourceIds) &&
      context.provenance.sourceIds.length > 0,
    context.provenance
  );
}

check("total_staff_reasonable", totalStaff >= 800, { totalStaff });

const unknownInput = getNFLTeamCoachingStaffEvidenceInput2026({
  team: "XXX",
  season: 2026,
  asOf: "2026-09-07",
});
check("unknown_registry_unavailable", unknownInput.status === "UNAVAILABLE", unknownInput.status);
check("unknown_registry_empty", unknownInput.observations.length === 0, unknownInput.observations.length);

const unsupportedInput = getNFLTeamCoachingStaffEvidenceInput2026({
  team: "BAL",
  season: 2025,
  asOf: "2026-09-07",
});
check("unsupported_season_registry_unavailable", unsupportedInput.status === "UNAVAILABLE", unsupportedInput.status);
check("unsupported_season_registry_empty", unsupportedInput.observations.length === 0, unsupportedInput.observations.length);

const unknownContext = evaluateNFLTeamContext({
  team: "XXX",
  season: 2026,
  asOf: "2026-09-07",
  observations: [],
});
check("unknown_context_coaching_unavailable", unknownContext.coaching?.status === "UNAVAILABLE", unknownContext.coaching?.status);
check("unknown_context_staff_empty", (unknownContext.coaching?.staff?.length ?? 0) === 0, unknownContext.coaching?.staff?.length);

const unsupportedContext = evaluateNFLTeamContext({
  team: "BAL",
  season: 2025,
  asOf: "2026-09-07",
  observations: [],
});
check("unsupported_context_coaching_unavailable", unsupportedContext.coaching?.status === "UNAVAILABLE", unsupportedContext.coaching?.status);
check("unsupported_context_staff_empty", (unsupportedContext.coaching?.staff?.length ?? 0) === 0, unsupportedContext.coaching?.staff?.length);

const result = {
  suite: "NFL 2026 Canonical Coaching Staff 32-Team Coverage Gate",
  version: VERSION,
  status: failures.length ? "FAIL" : "PASS",
  registryVersion: NFL_TEAM_COACHING_STAFF_EVIDENCE_REGISTRY_2026_VERSION,
  teams: TEAM_CODES,
  teamCount: registryTeams.length,
  totalStaff,
  passed: Object.values(checks).filter(Boolean).length,
  failed: failures.length,
  coverage,
  checks,
  failures,
};

console.log(JSON.stringify(result, null, 2));

assert.equal(failures.length, 0, `Coverage gate failures: ${failures.map((x) => x.name).join(", ")}`);
