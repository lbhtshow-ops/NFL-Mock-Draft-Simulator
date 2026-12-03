// LBHT MDS BETA-11 Package E: read-only OL / EDGE classification audit.
// Compares each production prospect's effective position group (after the governed OL designations)
// with the position the dated consensus boards list him at (BETA-09B3C consensus, 2026-12-02), and
// lists the DL prospects recorded with a generic "DL" label. Reports only; changes nothing.
// Usage (from frontend/): node scripts/auditBeta11PositionClassification.mjs <report.json>
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";
registerHooks({ resolve(s, c, n) { try { return n(s, c); } catch (e) { if (!/^\.{1,2}\//.test(s) || path.extname(s)) throw e; try { return n(`${s}.js`, c); } catch { return n(`${s}/index.js`, c); } } } });
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const load = (r) => import(pathToFileURL(path.join(root, "src", r)).href);
const { applyProspectPositionDesignation } = await load("data/footballIntelligence/prospectCatalog/ProspectPositionDesignations.js");
const { prospectPositionGroup } = await load("engines/draftRuntime/ProspectPositionGroups.js");
const out = process.argv[2];
if (!out) { console.error("usage: <report.json>"); process.exit(2); }
const players = JSON.parse(readFileSync(path.join(root, "data", "research-beta09b3e", "production_players_2027_snapshot_20261203.json"), "utf8"));
const consensus = JSON.parse(readFileSync(path.join(root, "data", "research-beta09b3c", "consensus_after_20261202.json"), "utf8")).consensus;
const byRef = new Map(consensus.filter((r) => r.poolRef).map((r) => [r.poolRef, r]));
const OL = new Set(["OT", "IOL"]); const FRONT = new Set(["EDGE", "DT"]);
const family = (group) => (OL.has(group) ? "OL" : FRONT.has(group) ? "DL" : group);
const rows = [];
for (const raw of players) {
  const player = applyProspectPositionDesignation(raw);
  const group = prospectPositionGroup(player.position) || player.position;
  if (!OL.has(group) && !FRONT.has(group) && !["DL", "DE", "NT", "OG", "C", "LB"].includes(player.position)) continue;
  const c = byRef.get(player.application_prospect_ref);
  const boardGroup = c ? prospectPositionGroup(c.position) || c.position : null;
  rows.push({ id: player.id, name: player.name, ref: player.application_prospect_ref, recorded: raw.position, effective: player.position, group, secondary: player.secondaryPositions || [], board: c?.position || null, boardGroup, consensusRank: c?.consensusValue ?? null, draftable: raw.draftable });
}
const mismatches = rows.filter((r) => r.boardGroup && r.boardGroup !== r.group && family(r.boardGroup) === family(r.group));
const crossFamily = rows.filter((r) => r.boardGroup && family(r.boardGroup) !== family(r.group));
const genericDl = rows.filter((r) => r.effective === "DL");
const count = (list, key) => list.reduce((a, r) => { a[r[key]] = (a[r[key]] || 0) + 1; return a; }, {});
const report = { contract: "Beta11PositionClassificationAudit", generatedAt: new Date().toISOString(), audited: rows.length, groups: count(rows, "group"),
  withinFamilyMismatches: mismatches, crossFamilyMismatches: crossFamily, genericDlLabels: genericDl.map(({ name, ref, boardGroup, consensusRank }) => ({ name, ref, board: boardGroup, consensusRank })) };
writeFileSync(out, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ audited: rows.length, groups: report.groups, withinFamily: mismatches.map((r) => `${r.name}: ${r.group} vs boards ${r.board}${r.secondary.length ? ` (secondary ${r.secondary.join("/")})` : ""} rank ${r.consensusRank}`), crossFamily: crossFamily.map((r) => `${r.name}: ${r.group} vs boards ${r.board}`), genericDl: genericDl.length }, null, 1));
