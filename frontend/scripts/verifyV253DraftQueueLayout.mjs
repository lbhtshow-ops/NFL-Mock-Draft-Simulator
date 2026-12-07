import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const root = path.resolve(import.meta.dirname, "..");
const component = fs.readFileSync(path.join(root, "src/components/p28/P28DraftOperationsCenter.jsx"), "utf8");
const css = fs.readFileSync(path.join(root, "src/styles/lbht-final-layer.css"), "utf8");

const checks = [
  ["queue entries have an isolated class", component.includes('className="p28-queue-entry"')],
  ["available status is visible per entry", component.includes('className="p28-queue-status">Available')],
  ["desktop identity column keeps a readable floor", /grid-template-columns:\s*32px minmax\(180px, 1fr\) auto/.test(css)],
  ["desktop actions occupy their own grid area", /grid-template-areas:\s*"priority identity status"\s*"priority reorder actions"/.test(css)],
  ["mobile has a dedicated three-row layout", /"priority identity status"\s*"priority reorder reorder"\s*"actions actions actions"/.test(css)],
  ["narrow mobile keeps identity separate", /"priority identity"\s*"priority status"\s*"priority reorder"\s*"actions actions"/.test(css)],
  ["names cannot break character by character", css.includes("word-break: normal") && css.includes("overflow-wrap: normal")],
  ["mobile actions retain touch targets", /min-height:\s*42px/.test(css)],
  ["queue identity and actions use bounded grid tracks", css.includes('grid-template-columns: 28px minmax(0, 1fr) auto') && css.includes('grid-template-columns: repeat(3, minmax(0, 1fr))')],
  ["hybrid workspace responds to queue container width", css.includes('container-type: inline-size') && css.includes('@container (max-width: 520px)') && css.includes('@container (max-width: 390px)')],
  ["queue does not introduce horizontal scrolling", !/p28-queue[^\{]*\{[^\}]*overflow-x:\s*auto/s.test(css)],
  ["existing queue persistence remains", component.includes("p28-draft-queue:${draft.id}")],
  ["existing reorder handlers remain", component.includes("moveQueued(player.id,-1)") && component.includes("moveQueued(player.id,1)")],
  ["existing scout, draft and remove actions remain", component.includes("onClick={()=>inspect(player)}") && component.includes("disabled={!canDraft}") && component.includes("onClick={()=>toggleQueue(player)}")],
];

const failed = checks.filter(([, pass]) => !pass);
for (const [name, pass] of checks) console.log(`${pass ? "PASS" : "FAIL"} ${name}`);
if (failed.length) process.exit(1);
console.log(`V25.3 Draft Queue regression: ${checks.length}/${checks.length} PASS`);
