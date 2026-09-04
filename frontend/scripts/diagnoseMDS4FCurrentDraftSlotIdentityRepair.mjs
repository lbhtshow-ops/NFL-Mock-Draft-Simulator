import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(here, "..");
const draftSource = fs.readFileSync(path.join(frontend, "src/pages/Draft.jsx"), "utf8");

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); console.log(`PASS ${name}`); passed += 1; }
  catch (error) { console.error(`FAIL ${name}: ${error.message}`); failed += 1; }
}

const currentIdentity = (asset) => {
  if (asset?.isFuturePick) return `future:${asset.id}`;
  const pickNumber = Number(asset?.draft_pick?.pick_number ?? asset?.pick_number);
  if (Number.isFinite(pickNumber)) return `current-slot:${pickNumber}`;
  const round = Number(asset?.draft_pick?.round ?? asset?.round);
  if (Number.isFinite(round)) return `current-round:${round}`;
  return `asset:${asset?.id}`;
};

check("Pick 19 collapses despite runtime/reference year mismatch", () => {
  const runtime = { id: 9919, draft_pick: { id: 700019, year: 2026, round: 1, pick_number: 19 } };
  const reference = { id: "current-reference-19", draft_pick: { id: 19, year: 2027, round: 1, pick_number: 19 } };
  assert.equal(currentIdentity(runtime), currentIdentity(reference));
});

check("Pick 51 collapses despite runtime/reference year mismatch", () => {
  const runtime = { id: 9951, draft_pick: { id: 700051, year: 2026, round: 2, pick_number: 51 } };
  const reference = { id: "current-reference-51", draft_pick: { id: 51, year: 2027, round: 2, pick_number: 51 } };
  assert.equal(currentIdentity(runtime), currentIdentity(reference));
});

check("SF Pick 27 collapses despite source-row mismatch", () => {
  const runtime = { id: 9927, draft_pick: { id: 800027, year: 2026, round: 1, pick_number: 27 } };
  const reference = { id: "current-reference-27", draft_pick: { id: 27, year: 2027, round: 1, pick_number: 27 } };
  assert.equal(currentIdentity(runtime), currentIdentity(reference));
});

check("SF Pick 58 collapses despite source-row mismatch", () => {
  const runtime = { id: 9958, draft_pick: { id: 800058, year: 2026, round: 2, pick_number: 58 } };
  const reference = { id: "current-reference-58", draft_pick: { id: 58, year: 2027, round: 2, pick_number: 58 } };
  assert.equal(currentIdentity(runtime), currentIdentity(reference));
});

check("future round-one pick remains distinct from current Pick 32", () => {
  const future = { id: "future-5-1", isFuturePick: true, draft_pick: { round: 1, pick_number: 32 } };
  const current = { id: 32, draft_pick: { year: 2027, round: 1, pick_number: 32 } };
  assert.notEqual(currentIdentity(future), currentIdentity(current));
});

check("Draft current-slot identity no longer includes row year metadata", () => {
  assert.match(draftSource, /return `current-slot:\$\{pickNumber\}`/);
  assert.doesNotMatch(draftSource, /current-slot:\$\{Number\.isFinite\(year\)/);
});

check("reference rows are filtered against active physical slots before merge", () => {
  assert.match(draftSource, /!activePhysicalPickIdentities\.has\(getCurrentPhysicalPickIdentity\(pick\)\)/);
});

check("final asset merge still deduplicates by canonical trade identity", () => {
  assert.match(draftSource, /const identity = getTradeAssetIdentity\(asset\)/);
  assert.match(draftSource, /if \(!uniqueAssets\.has\(identity\)\)/);
});

check("runtime assets remain preferred over reference assets", () => {
  const existingIndex = draftSource.indexOf("...existingPicks");
  const referenceIndex = draftSource.indexOf("...referenceCurrentPicks");
  assert.ok(existingIndex >= 0 && referenceIndex > existingIndex);
});

console.log(`\nMDS-4F Current Draft Slot Identity diagnostics: ${passed}/${passed + failed} passed; ${failed} failed.`);
if (failed > 0) process.exit(1);
console.log("MDS_4F_CURRENT_DRAFT_SLOT_IDENTITY_READY");
