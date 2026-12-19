// BETA-09B3: CPU-to-CPU trade announcements are exclusive to Broadcast mode.
// Static contract checks on src/pages/Draft.jsx (exit code 1 on any failure).
// Run from frontend/: node scripts/runBeta09B3AnnouncementChecks.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const source = readFileSync(path.join(here, "..", "src", "pages", "Draft.jsx"), "utf8");
let failures = 0;
const check = (ok, label) => { console.log(`${ok ? "PASS" : "FAIL"}  ${label}`); if (!ok) failures += 1; };

const start = source.indexOf("setDurableTradeHistory(Array.isArray(historyResponse.data)");
const end = source.indexOf("return true;", start);
const block = start > 0 && end > start ? source.slice(start, end) : "";
check(block.length > 0, "post-commit block of submitTrade located");

check(/const announceTrade = draftMode === "broadcast" \|\| !autonomous;/.test(block),
  "announceTrade = Broadcast, or a trade involving the user (not autonomous)");
// Owner decision (2026-12-19): the "Trade saved" pop-up is gone; the top-of-page announcement reports the trade.
check(!/title: "Trade saved"/.test(block) && !/setTradeNotice\(\{\s*kind: "success"/.test(block),
  "no 'Trade saved' pop-up after a completed trade");
check(/if \(announceTrade\) p32QueueAudio\(\s*tradeSoundRef\.current/.test(block),
  "trade-complete sound is gated by announceTrade");
check(/if \(announceTrade\) setBroadcastAnnouncement\(\{ type: "TRADE_COMPLETED"/.test(block),
  "TRADE COMPLETE overlay is gated by announceTrade");
check(!/(^|[^)]\s)setTradeNotice\(\{\s*kind: "success"/m.test(block.replace(/if \(announceTrade\) setTradeNotice/g, "")),
  "no ungated success notice remains");
check((block.match(/tradeSoundRef\.current/g) || []).length === 1, "exactly one trade-complete sound call, gated");

// Every mode still records the trade before any announcement decision.
const before = block.slice(0, block.indexOf("const announceTrade"));
check(/addTradeActivity\(\{/.test(before), "Trade History entry recorded before the announcement gate");
check(/setPicks\(updatedPicks\)/.test(source.slice(source.indexOf("setPicks(updatedPicks)") - 10, start)), "ownership applied to client state before the gate");
check(/initiator_type: autonomous \? "AUTONOMOUS_CPU_TO_CPU"/.test(source), "CPU-to-CPU trades still persisted with their own initiator type");

// Behaviour table: what each mode shows for each kind of trade.
const announce = (mode, autonomous) => mode === "broadcast" || !autonomous;
const table = [
  ["broadcast", true, true], ["standard", true, false], ["express", true, false], ["auto", true, false],
  ["broadcast", false, true], ["standard", false, true], ["express", false, true],
];
for (const [mode, autonomous, expected] of table) {
  check(announce(mode, autonomous) === expected, `${mode.padEnd(9)} ${autonomous ? "CPU-to-CPU " : "user trade "} -> ${expected ? "announced" : "silent"}`);
}

// Audio remains bound to the user's mute and volume preferences; Auto never plays audio.
check(/draftMode === "auto" \|\|[^\n]*\n\s*p32AudioSettingsRef\.current\.muted/.test(source), "audio queue refuses Auto mode and muted state");
// BETA-09B3C: the level is applied through the shared audio output (gain node, or element volume).
check(/draftAudioOutputRef\.current\.setLevel\(soundsMuted, soundVolume\)/.test(source), "volume preference applied to trade sounds");
// Announcements are transient state: nothing restores them on load.
check(!/sessionStorage[^\n]*broadcastAnnouncement|localStorage[^\n]*broadcastAnnouncement/.test(source), "announcements are never persisted, so a refresh cannot replay them");
check(/lbht:announced-trade-offers:/.test(source), "incoming-offer popups keep their one-per-offer replay guard");

console.log(failures ? `RESULT: FAIL (${failures})` : "RESULT: PASS");
process.exit(failures ? 1 : 0);
