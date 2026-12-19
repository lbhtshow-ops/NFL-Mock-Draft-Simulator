// Checks the weekly team-needs file (scripts/fie/refreshNFLTeamNeeds.mjs) and how Good Fits words it.
// Usage (from frontend/): node scripts/fie/runTeamNeedsChecks.mjs
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const data = JSON.parse(readFileSync(path.join(root, "src/data/footballIntelligence/nfl/teamNeeds/team-needs.json"), "utf8"));
const builder = readFileSync(path.join(root, "scripts/fie/refreshNFLTeamNeeds.mjs"), "utf8");
const GROUPS = ["QB", "RB", "WR", "TE", "OT", "IOL", "EDGE", "DT", "LB", "CB", "S"];
let failures = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? `: ${extra}` : ""}`); if (!ok) failures += 1; };

const teams = Object.entries(data.teams || {});
check("32 teams", teams.length === 32, String(teams.length));
check("every team has all 11 position groups", teams.every(([, t]) => GROUPS.every((g) => t[g])));
const rows = teams.flatMap(([team, t]) => GROUPS.map((g) => ({ team, g, ...t[g] })));
check("needs are whole numbers from 1 to 10", rows.every((r) => Number.isInteger(r.need) && r.need >= 1 && r.need <= 10));
const unexplained = rows.filter((r) => r.need >= 5 && !(r.reasons || []).length).map((r) => `${r.team} ${r.g}`);
check("every need of 5 or more has a reason", unexplained.length === 0, unexplained.join(", "));
check("at most four reasons per group", rows.every((r) => (r.reasons || []).length <= 4));
const reasons = rows.flatMap((r) => r.reasons || []);
check("no player grades or scores in reasons", !reasons.some((text) => /\bgrade\b|\bscore\b|\/100|\brated\b/i.test(text)));
check("offensive line reasons come from team pass protection or run blocking", reasons.some((text) => /pressured on \d+% of dropbacks|yards before contact/.test(text)));
const spread = rows.reduce((m, r) => (m[r.need] = (m[r.need] || 0) + 1, m), {});
const middle = (spread[3] || 0) + (spread[4] || 0) + (spread[5] || 0);
check("most groups sit in the middle (3-5)", middle / rows.length >= 0.6, JSON.stringify(spread));
check("high needs (8-10) stay rare", ((spread[8] || 0) + (spread[9] || 0) + (spread[10] || 0)) <= 12);
check("sources named in the file", /Pro Football Reference/.test(data.source?.note || "") && /Next Gen Stats/.test(data.source?.note || ""));
check("off-ball linebackers are told apart from edge rushers by coverage targets", /function olbRole/.test(builder) && /num\(a\.tgt\) >= 15/.test(builder));
check("starters ranked by snap share in games played", /sort\(\(a, b\) => snapShare\(b\) - snapShare\(a\)/.test(builder));
check("offense led by efficiency; other measures only soften it", /EFFICIENCY_LED/.test(builder) && /primary <= 0\.25 && blend > 0\.35/.test(builder));

check("pass protection also uses sacks plus hits per dropback from play-by-play", /pbpLine/.test(builder) && /PBP\[season\]\.hitRate/.test(builder));
check("run blocking also uses play-by-play line yards", /PBP\[season\]\.lineYards/.test(builder));
check("time to throw adjusts the line's share of pressure (current quarterback first)", /slowThrow == null\) slowThrow = ttt/.test(builder) && /holds the ball longer than most/.test(builder));
check("lineman penalties: top 10% with 7+ flags, proven non-aging linemen skipped", /flags >= 7 && rank >= 0\.9/.test(builder) && /!\(proven && !aging\)/.test(builder));
const flagged = reasons.filter((text) => /has been flagged \d+ times/.test(text));
check("penalty reasons are rare and never repeated", flagged.length <= 20 && new Set(flagged).size === flagged.length, String(flagged.length));
check("a hybrid player is judged once (shared spots skipped)", /shared: placed\.has\(s\.id\)/.test(builder) && /if \(!r \|\| s\.shared\) continue;/.test(builder));

check("lane run success: lineman spot from the depth chart, 40+ runs, league rate for that lane", /laneRecord/.test(builder) && /runs < 40/.test(builder) && /SPOT\.set\(p\.id, slot\.abbreviation\)/.test(builder));
check("lane reasons need a clear outlier (z <= -1.65 and bottom 15%) and soften for recent early picks", /lane\.z <= -1\.65 && rank <= 0\.15/.test(builder) && /still developing\)" : ""\}`/.test(builder));
check("with/without only when his absence matters (injured, aging, missing time, contract ending)", /absenceMatters \? withWithout/.test(builder) && /missed\.length < 3/.test(builder));
const laneReasons = reasons.filter((text) => /^Runs off /.test(text));
check("lane reasons are rare (at most 12 league-wide)", laneReasons.length <= 12, String(laneReasons.length));

// Good Fits wording.
const goodFits = readFileSync(path.join(root, "src/engines/TeamGoodFits.js"), "utf8");
check("Good Fits shows a moderate need's specific reason as a look ahead", /need >= 4 && specific\) reasons\.push\(`Looking ahead: \$\{specific\}`\)/.test(goodFits));
check("Good Fits keeps 'Fills a need' for bigger needs", /need >= 6\) reasons\.push\(specific \? `Fills a need: \$\{specific\}`/.test(goodFits));

console.log(failures ? `${failures} FAILED` : "ALL PASS");
process.exit(failures ? 1 : 0);
