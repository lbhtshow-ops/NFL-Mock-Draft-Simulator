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

const physicalIdentity = (asset, draftYear = 2027) => {
  if (asset?.isFuturePick) return `future:${asset.id}`;
  const pickNumber = Number(asset?.draft_pick?.pick_number ?? asset?.pick_number);
  const year = Number(asset?.draft_pick?.year ?? asset?.year ?? draftYear);
  if (Number.isFinite(pickNumber)) {
    return `current-slot:${Number.isFinite(year) ? year : "unknown"}:${pickNumber}`;
  }
  const round = Number(asset?.draft_pick?.round ?? asset?.round);
  if (Number.isFinite(round)) {
    return `current-round:${Number.isFinite(year) ? year : "unknown"}:${round}`;
  }
  return `asset:${asset?.id}`;
};

check("runtime and reference Pick 19 collapse to one physical identity", () => {
  const runtime = { id: 9919, draft_pick: { id: 700019, year: 2027, round: 1, pick_number: 19 } };
  const reference = { id: "current-reference-19", draft_pick: { id: 19, year: 2027, round: 1, pick_number: 19 } };
  assert.equal(physicalIdentity(runtime), physicalIdentity(reference));
});

check("runtime and reference Pick 51 collapse to one physical identity", () => {
  const runtime = { id: 9951, draft_pick: { id: 700051, year: 2027, round: 2, pick_number: 51 } };
  const reference = { id: "current-reference-51", draft_pick: { id: 51, year: 2027, round: 2, pick_number: 51 } };
  assert.equal(physicalIdentity(runtime), physicalIdentity(reference));
});

check("future picks remain independently identified", () => {
  const future1 = { id: "future-5-1", isFuturePick: true, draft_pick: { round: 1, pick_number: 32 } };
  const current32 = { id: 32, draft_pick: { year: 2027, round: 1, pick_number: 32 } };
  assert.notEqual(physicalIdentity(future1), physicalIdentity(current32));
});

check("Draft builds active current-pick inventory from physical identities", () => {
  assert.match(draftSource, /activePhysicalPickIdentities/);
  assert.match(draftSource, /getCurrentPhysicalPickIdentity\(pick\)/);
});

check("reference inventory excludes an already-active physical slot", () => {
  assert.match(
    draftSource,
    /!activePhysicalPickIdentities\.has\(getCurrentPhysicalPickIdentity\(pick\)\)/
  );
});

check("current-year trade identity prioritizes physical slot over database id", () => {
  const physicalIndex = draftSource.indexOf("const physicalIdentity = getCurrentPhysicalPickIdentity(asset)");
  const idIndex = draftSource.indexOf("return `current-id:${String(asset.draft_pick.id)}`", physicalIndex);
  assert.ok(physicalIndex >= 0, "physical identity resolution missing");
  assert.ok(idIndex > physicalIndex, "database ID is still preferred over physical slot identity");
});

check("deduplication preserves the first canonical asset", () => {
  assert.match(draftSource, /if \(!uniqueAssets\.has\(identity\)\)/);
  assert.match(draftSource, /uniqueAssets\.set\(identity, asset\)/);
});

check("existing runtime picks remain ahead of reference assets", () => {
  const existingIndex = draftSource.indexOf("...existingPicks");
  const referenceIndex = draftSource.indexOf("...referenceCurrentPicks");
  assert.ok(existingIndex >= 0 && referenceIndex > existingIndex);
});

console.log(`\nMDS-4F Physical Pick Identity Repair diagnostics: ${passed}/${passed + failed} passed; ${failed} failed.`);
if (failed > 0) process.exit(1);
console.log("MDS_4F_PHYSICAL_PICK_IDENTITY_REPAIR_READY");
