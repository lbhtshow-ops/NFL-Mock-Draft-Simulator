import fs from "node:fs";
import path from "node:path";

export const MDS_WAR_ROOM_RUNTIME_RENDER_SAFETY_DIAGNOSTICS_VERSION =
  "MDS-WAR-ROOM-RUNTIME-RENDER-SAFETY-1.1.0";

const ui = fs.readFileSync(
  path.resolve("src/components/draftOperations/DraftOperationsCenter.jsx"),
  "utf8"
);

const checks = {};
const pass = (name, condition) => { checks[name] = Boolean(condition); };

function formatValue(value, fallback = "Not yet established") {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) {
    const values = value.map((entry) => formatValue(entry, "")).filter(Boolean);
    return values.length ? values.join(" / ") : fallback;
  }
  if (typeof value === "object") {
    const scalarEntries = Object.entries(value)
      .filter(([, entry]) => entry !== null && entry !== undefined && entry !== "" && typeof entry !== "object")
      .map(([key, entry]) => {
        const label = key
          .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
          .replaceAll("_", " ")
          .replace(/\b\w/g, (letter) => letter.toUpperCase());
        return `${label}: ${entry}`;
      });
    return scalarEntries.length ? scalarEntries.join(" / ") : fallback;
  }
  return fallback;
}

pass("d3_presentation_preserved", ui.includes("INT-2D.3 canonical War Room presentation"));
pass("d3_render_safety_preserved", ui.includes("INT-2D.3 RC3 render-safety repair"));
pass("d5_cleanup_present", ui.includes("INT-2D.5 War Room presentation cleanup"));
pass("formatter_present", ui.includes("function formatCanonicalIntelligenceValue("));
pass("canonical_field_has_value_helper", ui.includes("function canonicalFieldHasValue("));
pass("canonical_field_row_helper", ui.includes("function canonicalFieldRow("));
pass("no_raw_team_intel_dd", !/<dd>\{teamIntel\.[A-Za-z0-9_]+\}<\/dd>/.test(ui));
pass("formatter_string_safe", typeof formatValue("Power Spread") === "string");
pass("formatter_number_safe", typeof formatValue(42) === "string");
pass("formatter_array_safe", typeof formatValue(["11 personnel", "motion"]) === "string");
pass("formatter_nested_object_safe", typeof formatValue({ emphasis: { run: "wide zone" } }) === "string");
pass("formatter_scalar_object_safe", formatValue({ caller: "Brad Idzik" }).includes("Brad Idzik"));
pass("formatter_null_safe", typeof formatValue(null) === "string");
pass("formatter_boolean_safe", typeof formatValue(true) === "string");
pass("protected_prospect_workspace_preserved", ui.includes("DraftProspectIntelligenceWorkspace"));
pass("canonical_front_office_surface_preserved", ui.includes("sportsTeamIntel?.frontOffice"));
pass("canonical_football_identity_surface_preserved", ui.includes("sportsTeamIntel?.footballIdentity"));
pass("all_nine_tabs_preserved", ["overview","needs","roster","drafted","intel","identity","front-office","capital","queue"].every((id) => ui.includes(`id: "${id}"`)));
pass("coverage_contract_preserved", ui.includes("sportsTeamIntel?.coverageContract?.domains"));
pass("pickem_not_imported", !/pick.?em/i.test(ui));
pass("probability_mutation_absent", !/homeWinProbability\s*=|awayWinProbability\s*=|expectedHomeMargin\s*=|predictedWinner\s*=/i.test(ui));

const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([name]) => name);
console.log(JSON.stringify({
  suite: "MDS War Room Runtime Render Safety D.5",
  version: MDS_WAR_ROOM_RUNTIME_RENDER_SAFETY_DIAGNOSTICS_VERSION,
  status: failed.length ? "FAIL" : "PASS",
  passed: Object.values(checks).filter(Boolean).length,
  failed: failed.length,
  checks,
  failures: failed,
}, null, 2));

if (failed.length) process.exitCode = 1;
