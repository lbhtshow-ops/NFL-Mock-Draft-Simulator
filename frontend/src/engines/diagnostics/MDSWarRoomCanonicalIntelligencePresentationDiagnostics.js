import fs from "node:fs";
import path from "node:path";

export const MDS_WAR_ROOM_CANONICAL_INTELLIGENCE_PRESENTATION_DIAGNOSTICS_VERSION =
  "MDS-WAR-ROOM-CANONICAL-INTELLIGENCE-PRESENTATION-1.1.1";

const ui = fs.readFileSync(
  path.resolve("src/components/draftOperations/DraftOperationsCenter.jsx"),
  "utf8"
);
const css = fs.readFileSync(
  path.resolve("src/styles/draft-operations-next.css"),
  "utf8"
);
const adapter = fs.readFileSync(
  path.resolve("src/data/sportsIntelligence/adapters/MDSTeamContextPresentationAdapter.js"),
  "utf8"
);

const checks = {};
const pass = (name, condition) => { checks[name] = Boolean(condition); };

pass("d3_presentation_preserved", ui.includes("INT-2D.3 canonical War Room presentation"));
pass("d5_cleanup_marker", ui.includes("INT-2D.5 War Room presentation cleanup"));
pass("protected_prospect_workspace_preserved", ui.includes("DraftProspectIntelligenceWorkspace"));
pass("canonical_front_office_surface_consumed", ui.includes("sportsTeamIntel?.frontOffice"));
pass("canonical_football_identity_surface_consumed", ui.includes("sportsTeamIntel?.footballIdentity"));
pass("canonical_coaching_staff_exposed", adapter.includes("coachingStaff: context?.coaching?.staff || []"));
pass("canonical_coaching_staff_consumed", ui.includes("canonicalFrontOffice?.coachingStaff || []"));
pass("executive_leadership_dynamic", ui.includes("executiveLeadershipRows.length ?"));
pass("football_operations_dynamic", ui.includes("footballOperationsDetailRows.length ?"));
pass("generic_football_operations_hero_removed", !ui.includes("<span>Football Operations</span>"));
pass("actual_primary_football_operations_role", ui.includes("primaryFootballOperationsRow.label"));
pass("coaching_staff_heading", ui.includes("<h3>Coaching Staff</h3>"));
pass("old_coaching_leadership_removed", !ui.includes("<h3>Coaching Leadership</h3>"));
pass("full_coaching_staff_expandable", ui.includes("Full Coaching Staff ({canonicalCoachingStaff.length})"));
pass("position_staff_surface_available", ui.includes("canonicalCoachingStaff.map"));
pass("absent_roles_can_remain_absent", ui.includes("const coachingLeadershipRows = [") && ui.includes("].filter(Boolean);"));
pass("football_decision_makers_dynamic", ui.includes("canonicalDecisionMakers.length ?"));
pass("team_building_dynamic", ui.includes("teamBuildingRows.length ?"));
pass("continuity_dynamic", ui.includes("continuityRows.length ?"));
pass("transitional_draft_context_separated", ui.includes("<h3>Transitional Draft Context</h3>"));
pass("risk_profile_labeled_transitional", ui.includes("Transitional until Draft Intelligence"));
pass("offensive_profile_present", ui.includes("Offensive Profile"));
pass("defensive_profile_present", ui.includes("Defensive Profile"));
pass("all_nine_war_room_tabs_preserved", ["overview","needs","roster","drafted","intel","identity","front-office","capital","queue"].every((id) => ui.includes(`id: "${id}"`)));
pass("coverage_contract_preserved", ui.includes("sportsTeamIntel?.coverageContract?.domains"));
pass("pickem_not_imported", !/pick.?em/i.test(ui));
pass("probability_mutation_absent", !/homeWinProbability\s*=|awayWinProbability\s*=|expectedHomeMargin\s*=|predictedWinner\s*=/i.test(ui));
pass("d5_css_marker", css.includes("INT-2D.5 WAR ROOM PRESENTATION CLEANUP"));
pass("coaching_grid_css", css.includes(".next-war-coaching-staff-grid"));
pass("mobile_layout_css", css.includes("@media (max-width: 900px)"));

const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
console.log(JSON.stringify({
  suite: "MDS War Room Canonical Intelligence Presentation D.5",
  version: MDS_WAR_ROOM_CANONICAL_INTELLIGENCE_PRESENTATION_DIAGNOSTICS_VERSION,
  status: failed.length ? "FAIL" : "PASS",
  passed: Object.values(checks).filter(Boolean).length,
  failed: failed.length,
  checks,
  failures: failed,
}, null, 2));

if (failed.length) process.exitCode = 1;
