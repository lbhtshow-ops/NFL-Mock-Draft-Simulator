import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const path = fileURLToPath(new URL("../src/data/footballIntelligence/nfl/draftOrder/CurrentDynamicDraftOrderSnapshot.json", import.meta.url));
const snapshot = JSON.parse(fs.readFileSync(path, "utf8"));
const codes = new Set(["ARI","ATL","BAL","BUF","CAR","CHI","CIN","CLE","DAL","DEN","DET","GB","HOU","IND","JAX","KC","LAC","LAR","LV","MIA","MIN","NE","NO","NYG","NYJ","PHI","PIT","SEA","SF","TB","TEN","WAS"]);
assert.equal(snapshot.contract, "FIE_DYNAMIC_NFL_DRAFT_ORDER");
assert.ok(["PROJECTED", "PROVISIONAL", "FINAL"].includes(snapshot.status));
assert.match(snapshot.snapshotId, /^20\d{2}-20\d{2}-\d{2}-\d{2}$/);
assert.match(snapshot.freshness?.asOf || "", /^20\d{2}-\d{2}-\d{2}$/);
assert.equal(snapshot.firstRound?.length, 32);
assert.deepEqual(snapshot.firstRound.map((row) => row.slot), Array.from({ length: 32 }, (_, index) => index + 1));
assert.equal(new Set(snapshot.firstRound.map((row) => row.originalTeam)).size, 32);
snapshot.firstRound.forEach((row) => {
  assert.ok(codes.has(row.originalTeam), `unknown original team ${row.originalTeam}`);
  assert.ok(codes.has(row.currentTeam), `unknown current team ${row.currentTeam}`);
});
console.log(JSON.stringify({ validated: true, snapshotId: snapshot.snapshotId, status: snapshot.status, asOf: snapshot.freshness.asOf }));
