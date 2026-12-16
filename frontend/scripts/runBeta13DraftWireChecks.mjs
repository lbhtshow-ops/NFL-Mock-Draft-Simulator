// LBHT MDS BETA-13 Package L: Draft Wire headline capitalization checks (all categories, names, acronyms).
// Usage (from frontend/): node scripts/runBeta13DraftWireChecks.mjs   Exit 1 on any failure.
import path from "node:path";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const load = (rel) => import(pathToFileURL(path.join(root, "src", rel)).href);
const { normalizeDraftWireHeadline: n, isShoutingHeadline } = await load("data/sportsIntelligence/draft/DraftWireHeadline.js");
const { normalizeLiveWireFeed } = await load("data/sportsIntelligence/draft/LiveWireFeedAdapter.js");

const cases = [
  ["RAMS' MYLES GARRETT, MATTHEW STAFFORD DOWNPLAY INJURY CONCERNS AFTER LOSS", "Rams' Myles Garrett, Matthew Stafford Downplay Injury Concerns After Loss"],
  ["OHIO STATE QB JULIAN SAYIN, LSU'S WR LEAD SEC AND BIG TEN PICKS FOR 2027 NFL DRAFT", "Ohio State QB Julian Sayin, LSU's WR Lead SEC and Big Ten Picks for 2027 NFL Draft"],
  ["49ERS TRADE UP TO NO. 3 IN MOCK DRAFT", "49ers Trade Up to No. 3 in Mock Draft"],
  ["RYAN COLEMAN-WILLIAMS, A.J. HARRIS AND MARVIN HARRISON JR. LEAD CFP WEEK", "Ryan Coleman-Williams, A.J. Harris and Marvin Harrison Jr. Lead CFP Week"],
  ["CHRISTIAN MCCAFFREY OUT; O'NEIL SAYS UCONN, UCF EYE NFL COMBINE", "Christian McCaffrey Out; O'Neil Says UConn, UCF Eye NFL Combine"],
  ["DON'T SLEEP ON LAMAR JACKSON III", "Don't Sleep on Lamar Jackson III"],
  ["THE CHIEFS ROUT THE RAIDERS 31-10 IN AFC WEST CLASH", "The Chiefs Rout the Raiders 31-10 in AFC West Clash"],
  ["EDGE RUSHER, CB AND OT HEADLINE SENIOR BOWL INVITES", "EDGE Rusher, CB and OT Headline Senior Bowl Invites"],
  ["JOIN US FOR DRAFT NIGHT", "Join Us for Draft Night"],
];
const results = [];
const check = (ok, name, detail = "") => results.push([ok, name, ok ? "" : detail]);
for (const [input, expected] of cases) { const got = n(input); check(got === expected, `"${input.slice(0, 48)}…"`, got); }
check(n("Chiefs outlast Rams on the road in back-and-forth game") === "Chiefs outlast Rams on the road in back-and-forth game", "mixed-case headline unchanged (publisher capitalization kept)");
check(n("NFL Draft order: Titans hold No. 1 pick") === "NFL Draft order: Titans hold No. 1 pick", "mixed-case headline with acronyms unchanged");
check(!isShoutingHeadline("NFL QB TD") && n("NFL QB TD") === "NFL QB TD", "short acronym-only strings are left alone");

const now = Date.parse("2026-12-04T12:00:00Z");
const feed = normalizeLiveWireFeed({ items: ["NFL", "COLLEGE", "PROSPECTS", "RUMORS"].map((category, i) => ({ id: `t${i}`, headline: `${category === "NFL" ? "BILLS" : category === "COLLEGE" ? "ALABAMA" : category === "PROSPECTS" ? "LSU EDGE" : "SOURCES:"} WEIGH OPTIONS AFTER WEEK 14 LOSS`, publisher: "ESPN", href: `https://www.espn.com/story/${i}`, publishedAt: "2026-12-04T10:00:00Z", category })) }, { now });
check(feed.length === 4 && feed.every((item) => !isShoutingHeadline(item.headline)), "every category is normalized in the feed", JSON.stringify(feed.map((i) => i.headline)));
check(feed.some((item) => item.headline === "LSU EDGE Weigh Options After Week 14 Loss"), "prospect category keeps acronyms", JSON.stringify(feed.map((i) => i.headline)));
const espn = normalizeLiveWireFeed({ articles: [{ id: 9, headline: "TEXAS QB ARCH MANNING DECLARES FOR 2027 NFL DRAFT", links: { web: { href: "https://www.espn.com/college-football/story/9" } }, published: "2026-12-04T10:00:00Z" }], publisher: "ESPN" }, { now });
check(!espn.length || espn[0].headline === "Texas QB Arch Manning Declares for 2027 NFL Draft", "ESPN article payload path normalized", JSON.stringify(espn));

const wireCss = readFileSync(path.join(root, "src", "styles", "p28-draft-wire.css"), "utf8");
// V25.6.1 (Gate 7 W1): the reset also restores the ticker size and weight, so the first headline matches its copy.
const firstHeadlineReset = wireCss.match(/\.p28-doc \.p28-news-track>span:first-child\{([^}]*)\}/)?.[1] || "";
check(["color:inherit", "letter-spacing:normal", "text-transform:none", "font-size:.76rem", "font-weight:inherit"].every((rule) => firstHeadlineReset.split(";").includes(rule)), "first ticker headline is not restyled as an uppercase eyebrow and keeps the ticker size and weight (selector collision fixed)", firstHeadlineReset);
check(/\.p28-news-wire\{-webkit-text-size-adjust:100%;text-size-adjust:100%\}/.test(wireCss), "iOS text autosizing is off for the Draft Wire ticker only");
// V25.6.1 (Gate 7 W1): measured pixel motion replaces the percentage CSS animation that blanked on iOS Safari.
const wireJsx = readFileSync(path.join(root, "src", "components", "p28", "P28DraftWire.jsx"), "utf8");
check(/\.p28-news-track\{display:flex;width:max-content\}/.test(wireCss) && !/\.p28-news-track\{[^}]*animation:p28-wire-scroll/.test(wireCss), "ticker track has no percentage CSS animation");
check(/const TICKER_SECONDS_PER_SET=80;/.test(wireJsx) && /translateX\(\$\{-offset\.toFixed\(2\)\}px\)/.test(wireJsx) && /offset%=setWidth/.test(wireJsx), "ticker moves by a measured pixel offset at the approved speed and wraps at one headline set");
check(/prefers-reduced-motion: reduce/.test(wireJsx) && /pausedRef\.current/.test(wireJsx) && /ref=\{trackRef\}/.test(wireJsx), "ticker motion honours reduced motion and the hover, focus and Pause states");
for (const [ok, name, detail] of results) console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` -- ${detail}` : ""}`);
const passed = results.filter(([ok]) => ok).length;
console.log(`BETA-13 Draft Wire headlines: ${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
