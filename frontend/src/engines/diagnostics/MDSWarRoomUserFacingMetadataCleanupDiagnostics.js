import fs from "node:fs";
import path from "node:path";

export const MDS_WAR_ROOM_USER_FACING_METADATA_CLEANUP_DIAGNOSTICS_VERSION =
  "MDS-WAR-ROOM-USER-FACING-METADATA-CLEANUP-1.0.0";

const ui = fs.readFileSync(
  path.resolve("src/components/draftOperations/DraftOperationsCenter.jsx"),
  "utf8"
);
const css = fs.readFileSync(
  path.resolve("src/styles/draft-operations-next.css"),
  "utf8"
);

const checks = {};
const pass = (name, condition) => { checks[name] = Boolean(condition); };

pass("rc3_marker", ui.includes("INT-2D.5 RC3 user-facing metadata cleanup"));
pass("d5_surface_preserved", ui.includes("INT-2D.5 War Room presentation cleanup"));
pass("nine_tabs_preserved", ["overview","needs","roster","drafted","intel","identity","front-office","capital","queue"].every((id) => ui.includes(`id: "${id}"`)));
pass("prospect_workspace_preserved", ui.includes("DraftProspectIntelligenceWorkspace"));
pass("coaching_staff_preserved", ui.includes("<h3>Coaching Staff</h3>"));
pass("football_operations_preserved", ui.includes("<h3>Football Operations</h3>"));
pass("football_decision_makers_preserved", ui.includes("<h3>Football Decision Makers</h3>"));
pass("primary_role_dedup_logic_present", ui.includes("const footballOperationsDetailRows ="));
pass("detail_rows_used", ui.includes("footballOperationsDetailRows.map"));
pass("actual_canonical_roles_label_removed", !ui.includes("Actual canonical roles"));
pass("executive_organization_label_removed", !ui.includes("<h3>Executive Leadership</h3><span>Organization</span>"));
pass("primary_tile_evidence_not_rendered", !ui.includes("<small>{primaryFootballOperationsRow.evidence}</small>"));
pass("head_coach_evidence_not_rendered", !ui.includes("<small>{canonicalEvidenceLabel(canonicalFrontOfficeFields.headCoach)}</small>"));
pass("offensive_playcaller_evidence_not_rendered", !ui.includes("<small>{canonicalEvidenceLabel(canonicalIdentityFields.offensivePlayCaller)}</small>"));
pass("defensive_playcaller_evidence_not_rendered", !ui.includes("<small>{canonicalEvidenceLabel(canonicalIdentityFields.defensivePlayCaller)}</small>"));
pass("full_staff_provenance_not_rendered", !ui.includes('<small>{[person.classification, person.sourceType].filter(Boolean).join(" / ").replaceAll("_", " ") || "Canonical FIE"}</small>'));
pass("decision_maker_provenance_not_rendered", !ui.includes("Evidence-backed authority represented by actual organizational roles."));
pass("canonical_team_identity_copy_removed", !ui.includes("<small>Canonical team identity</small>"));
pass("coverage_legend_runtime_preserved", ui.includes("next-war-coverage-legend"));
pass("coverage_contract_preserved", ui.includes("sportsTeamIntel?.coverageContract?.domains"));
pass("coverage_legend_hidden_from_normal_ui", /\.next-war-coverage-legend,\s*\n\.next-war-coverage-status\s*\{\s*display:\s*none;/.test(css));
pass("coverage_status_hidden_from_normal_ui", css.includes(".next-war-coverage-status"));
pass("metadata_cleanup_css_marker", css.includes("INT-2D.5 RC3 USER-FACING METADATA CLEANUP"));
pass("pickem_not_imported", !/pick.?em/i.test(ui));
pass("probability_mutation_absent", !/homeWinProbability\s*=|awayWinProbability\s*=|expectedHomeMargin\s*=|predictedWinner\s*=/i.test(ui));

const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
console.log(JSON.stringify({
  suite: "MDS War Room User-Facing Metadata Cleanup",
  version: MDS_WAR_ROOM_USER_FACING_METADATA_CLEANUP_DIAGNOSTICS_VERSION,
  status: failed.length ? "FAIL" : "PASS",
  passed: Object.values(checks).filter(Boolean).length,
  failed: failed.length,
  checks,
  failures: failed,
}, null, 2));

if (failed.length) process.exitCode = 1;
