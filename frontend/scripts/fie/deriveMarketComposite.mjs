// Derive LBHT's own combined market rank from privately held source boards.
//
// Inputs (kept privately, never shipped or committed): the original CompositeBigBoard.js and
// P28MarketBoardExpansion.js, in the folder given by FIE_PRIVATE_MARKET_DIR.
// Output: src/data/footballIntelligence/market/derived-market-composite.json, which holds only
// LBHT's derived values per prospect (combined rank, best/worst, number of independent boards).
// No source's list, order or per-source rank is written.
//
// Usage: FIE_PRIVATE_MARKET_DIR="D:/LBHT/FIE-private/market-evidence-20261217" node scripts/fie/deriveMarketComposite.mjs
import { readFileSync, writeFileSync, mkdtempSync, copyFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const privateDir = process.env.FIE_PRIVATE_MARKET_DIR;
if (!privateDir) throw new Error("Set FIE_PRIVATE_MARKET_DIR to the private market evidence folder.");

const work = mkdtempSync(path.join(tmpdir(), "fie-market-"));
try {
  copyFileSync(path.join(privateDir, "P28MarketBoardExpansion.js"), path.join(work, "P28MarketBoardExpansion.js"));
  const original = readFileSync(path.join(privateDir, "CompositeBigBoard.js"), "utf8");
  writeFileSync(path.join(work, "CompositeBigBoard.mjs"), `${original}\nexport const __observations = observations;\n`);
  // The expansion module is plain ESM; give it an .mjs twin so Node loads it as a module.
  writeFileSync(path.join(work, "P28MarketBoardExpansion.mjs"), readFileSync(path.join(work, "P28MarketBoardExpansion.js"), "utf8"));
  writeFileSync(path.join(work, "CompositeBigBoard.mjs"), readFileSync(path.join(work, "CompositeBigBoard.mjs"), "utf8").replace("./P28MarketBoardExpansion.js", "./P28MarketBoardExpansion.mjs"));
  const board = await import(pathToFileURL(path.join(work, "CompositeBigBoard.mjs")).href);

  const groupOf = new Map(board.P28_MARKET_BOARD_SOURCES.map((source) => [source.id, source.analystGroup]));
  const median = (ranks) => {
    const sorted = [...ranks].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  };

  const entries = {};
  for (const [key, list] of board.__observations.entries()) {
    const ranks = list.map((item) => item.rank);
    const groups = new Set(list.map((item) => groupOf.get(item.sourceId)).filter(Boolean)).size;
    entries[key] = [median(ranks), Math.min(...ranks), Math.max(...ranks), groups];
  }

  const sources = board.P28_MARKET_BOARD_SOURCES;
  const output = {
    contract: "LBHT_DERIVED_MARKET_COMPOSITE",
    version: 1,
    derivedOn: new Date().toISOString().slice(0, 10),
    method: "Median of the ranks a prospect receives across the public draft boards LBHT tracks; best and worst rank; number of independent analyst groups. LBHT's own derived values; no source's list or per-source rank is included.",
    boardCount: sources.length,
    newestBoardPublishedAt: sources.map((source) => source.publishedAt).filter(Boolean).sort().at(-1) || null,
    fields: ["compositeRank", "best", "worst", "independentGroupCount"],
    entries,
  };
  const out = path.resolve("src/data/footballIntelligence/market/derived-market-composite.json");
  writeFileSync(out, `${JSON.stringify(output)}\n`);
  console.log(`Wrote ${Object.keys(entries).length} derived entries from ${sources.length} boards to ${out}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
