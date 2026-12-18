// V25.7 grader process (docs/v257/V25_7_FINAL_DESIGN.md section 5.4). Started and supervised by
// backend/apps/evaluation_worker.py with --max-old-space-size; it grades one draft at a time.
//
// Protocol: one JSON request per line on stdin, one JSON reply per line on stdout.
//   request: {"id": 7, "bundle": "<absolute path to evaluator-*.mjs.gz>", "sha256": "<hex>", "record": {...}, "inventory": [...]}
//   reply:   {"id": 7, "ok": true, "result": {evaluations, evaluationVersion, selectionFingerprint, tradeInputs}, "rss": <bytes>}
//            {"id": 7, "ok": false, "code": "BUNDLE_SHA_MISMATCH" | "BUNDLE_UNREADABLE" | "BAD_REQUEST" | "GRADE_ERROR", "rss": <bytes>}
// A bundle is loaded only after its SHA-256 matches the one recorded for the draft. At most two bundles stay loaded.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";

const CACHE = path.join(os.tmpdir(), "lbht-evaluator-cache");
const loaded = new Map();

async function loadBundle(file, sha256) {
  if (loaded.has(sha256)) return loaded.get(sha256);
  let code;
  try { code = gunzipSync(readFileSync(file)); } catch { throw Object.assign(new Error("unreadable"), { code: "BUNDLE_UNREADABLE" }); }
  if (createHash("sha256").update(code).digest("hex") !== sha256) throw Object.assign(new Error("sha"), { code: "BUNDLE_SHA_MISMATCH" });
  mkdirSync(CACHE, { recursive: true });
  const target = path.join(CACHE, `${sha256}.mjs`);
  if (!existsSync(target) || createHash("sha256").update(readFileSync(target)).digest("hex") !== sha256) writeFileSync(target, code);
  const module = await import(pathToFileURL(target).href);
  if (typeof module.gradeRecord !== "function") throw Object.assign(new Error("exports"), { code: "BUNDLE_UNREADABLE" });
  if (loaded.size >= 2) loaded.delete(loaded.keys().next().value);
  loaded.set(sha256, module);
  return module;
}

const reply = (value) => process.stdout.write(`${JSON.stringify({ ...value, rss: process.memoryUsage().rss })}\n`);
const lines = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of lines) {
  if (!line.trim()) continue;
  let request;
  try { request = JSON.parse(line); } catch { reply({ id: null, ok: false, code: "BAD_REQUEST" }); continue; }
  const { id, bundle, sha256, record, inventory } = request || {};
  if (typeof bundle !== "string" || !/^[0-9a-f]{64}$/.test(String(sha256)) || !record || !Array.isArray(inventory)) { reply({ id, ok: false, code: "BAD_REQUEST" }); continue; }
  let module;
  try { module = await loadBundle(bundle, sha256); } catch (error) { reply({ id, ok: false, code: error.code || "BUNDLE_UNREADABLE" }); continue; }
  try { reply({ id, ok: true, result: module.gradeRecord(record, inventory) }); }
  catch (error) { process.stderr.write(`grade error: ${error?.message || error}\n`); reply({ id, ok: false, code: "GRADE_ERROR" }); }
}
