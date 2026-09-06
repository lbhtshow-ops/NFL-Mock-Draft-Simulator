import assert from "node:assert/strict";
import {
  createNFLTeamCoachingSchemeEvidence,
  NFL_TEAM_COACHING_STAFF_ROLES,
} from "../teamIntelligence/context/NFLTeamCoachingSchemeEvidenceContract.js";
import { synthesizeNFLTeamCoachingIntelligence } from "../teamIntelligence/context/NFLTeamCoachingIntelligence.js";

const checks = {};
const pass = (name, condition) => {
  checks[name] = Boolean(condition);
  assert.ok(condition, name);
};

const evidence = createNFLTeamCoachingSchemeEvidence({
  team: "CAR",
  season: 2026,
  asOf: "2026-09-06",
  observations: [
    {domain:"COACHING",subject:"HEAD_COACH",role:NFL_TEAM_COACHING_STAFF_ROLES.HEAD_COACH,
     value:"Dave Canales",title:"Head Coach",displayName:"Dave Canales",classification:"FACT",
     sourceId:"car-official-staff",sourceType:"OFFICIAL_CLUB",verifiedAt:"2026-09-06",
     effectiveFrom:"2026-01-01",confidence:1},
    {domain:"COACHING",subject:"OFFENSIVE_COORDINATOR",role:NFL_TEAM_COACHING_STAFF_ROLES.OFFENSIVE_COORDINATOR,
     value:"Brad Idzik",title:"Offensive Coordinator",displayName:"Brad Idzik",classification:"FACT",
     sourceId:"car-official-staff",sourceType:"OFFICIAL_CLUB",verifiedAt:"2026-09-06",
     effectiveFrom:"2026-01-01",confidence:1},
    {domain:"COACHING",subject:"QUARTERBACKS_COACH",role:NFL_TEAM_COACHING_STAFF_ROLES.QUARTERBACKS_COACH,
     value:"Example Quarterbacks Coach",title:"Quarterbacks Coach",displayName:"Example Quarterbacks Coach",
     classification:"FACT",sourceId:"car-official-staff",sourceType:"OFFICIAL_CLUB",
     verifiedAt:"2026-09-06",effectiveFrom:"2026-01-01",confidence:1},
    {domain:"COACHING",subject:"RUN_GAME_COORDINATOR",role:NFL_TEAM_COACHING_STAFF_ROLES.RUN_GAME_COORDINATOR,
     value:{displayName:"Example Run Game Coach",title:"Assistant Head Coach / Run Game Coordinator"},
     classification:"FACT",sourceId:"car-official-staff",sourceType:"OFFICIAL_CLUB",
     verifiedAt:"2026-09-06",effectiveFrom:"2026-01-01",confidence:1},
  ],
});

const intel = synthesizeNFLTeamCoachingIntelligence(evidence);

pass("contract_version", evidence.contractVersion === "FIE-NFL-TEAM-COACHING-SCHEME-EVIDENCE-1.1.0");
pass("intelligence_version", intel.intelligenceVersion === "FIE-NFL-TEAM-COACHING-INTELLIGENCE-1.1.0");
pass("evidence_available", evidence.status === "AVAILABLE");
pass("intelligence_available", intel.status === "AVAILABLE");
pass("legacy_head_coach_preserved", intel.identity.headCoach === "Dave Canales");
pass("legacy_offensive_coordinator_preserved", intel.identity.offensiveCoordinator === "Brad Idzik");
pass("legacy_defensive_coordinator_surface_preserved", "defensiveCoordinator" in intel.identity);
pass("legacy_offensive_playcaller_surface_preserved", "offensivePlayCaller" in intel.identity);
pass("legacy_defensive_playcaller_surface_preserved", "defensivePlayCaller" in intel.identity);
pass("special_teams_summary_additive", "specialTeamsCoordinator" in intel.identity);
pass("full_staff_surface_present", Array.isArray(intel.staff));
pass("full_staff_count", intel.staff.length === 4);
pass("position_coach_supported", intel.staff.some((entry) => entry.role === "QUARTERBACKS_COACH"));
pass("specialty_role_supported", intel.staff.some((entry) => entry.role === "RUN_GAME_COORDINATOR"));
pass("exact_title_preserved", intel.staff.some((entry) => entry.title === "Assistant Head Coach / Run Game Coordinator"));
pass("object_value_display_name_supported", intel.staff.some((entry) => entry.displayName === "Example Run Game Coach"));
pass("role_groups_present", Boolean(intel.roleGroups.QUARTERBACKS_COACH?.length));
pass("official_source_preserved", intel.staff.every((entry) => entry.sourceType === "OFFICIAL_CLUB"));
pass("verified_at_preserved", intel.staff.every((entry) => entry.verifiedAt === "2026-09-06"));
pass("effective_from_preserved", intel.staff.every((entry) => entry.effectiveFrom === "2026-01-01"));
pass("no_strength_score", intel.strengthScore === null);
pass("no_adjustment", intel.adjustment === null);
pass("provenance_preserved", evidence.provenance.sourceIds.includes("car-official-staff"));
pass("freshness_present", evidence.freshness.latestVerifiedAt === "2026-09-06");
pass("outputs_frozen", Object.isFrozen(intel) && Object.isFrozen(intel.staff) && Object.isFrozen(intel.roleGroups));
pass("role_taxonomy_has_qb", NFL_TEAM_COACHING_STAFF_ROLES.QUARTERBACKS_COACH === "QUARTERBACKS_COACH");
pass("role_taxonomy_has_secondary", NFL_TEAM_COACHING_STAFF_ROLES.SECONDARY_COACH === "SECONDARY_COACH");
pass("role_taxonomy_has_other", NFL_TEAM_COACHING_STAFF_ROLES.OTHER_COACHING_STAFF === "OTHER_COACHING_STAFF");

const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
console.log(JSON.stringify({
  suite: "NFL Canonical Coaching Staff Foundation",
  version: "FIE-NFL-CANONICAL-COACHING-STAFF-FOUNDATION-1.0.0",
  status: failed.length ? "FAIL" : "PASS",
  passed: Object.values(checks).filter(Boolean).length,
  failed: failed.length,
  checks,
  failures: failed,
}, null, 2));
