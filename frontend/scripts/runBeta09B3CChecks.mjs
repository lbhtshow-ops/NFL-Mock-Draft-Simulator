// BETA-09B3C/E regression checks: audio output, Big Board position groups, OL designations, scrolling.
// Exit code 1 on any failure. Run from frontend/: node scripts/runBeta09B3CChecks.mjs
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";

// Resolve the engines' extensionless relative imports under plain Node.
registerHooks({
  resolve(specifier, context, nextResolve) {
    try { return nextResolve(specifier, context); } catch (error) {
      if (!["ERR_MODULE_NOT_FOUND", "ERR_UNSUPPORTED_DIR_IMPORT"].includes(error?.code) || !/^\.{1,2}\//.test(specifier) || path.extname(specifier)) throw error;
      try { return nextResolve(`${specifier}.js`, context); } catch { return nextResolve(`${specifier}/index.js`, context); }
    }
  },
});

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, "..", "src");
const load = (relative) => import(pathToFileURL(path.join(src, relative)).href);
const { createDraftAudioOutput } = await load("engines/draftRuntime/DraftAudioOutput.js");
const groups = await load("engines/draftRuntime/ProspectPositionGroups.js");
const draft = readFileSync(path.join(src, "pages", "Draft.jsx"), "utf8");
const comparison = readFileSync(path.join(src, "components", "draftOperations", "ProspectComparisonWorkspace.jsx"), "utf8");

let failures = 0;
const check = (ok, label) => { console.log(`${ok ? "PASS" : "FAIL"}  ${label}`); if (!ok) failures += 1; };

// ---- A. Audio output -------------------------------------------------------------------------
const element = () => ({ volume: 1 });
{
  // No Web Audio (Node): element volume carries the level, mute is 0.
  const output = createDraftAudioOutput();
  const audio = element();
  output.register(audio);
  output.setLevel(false, 0.2);
  check(audio.volume === 0.2 && !output.isRouted, "without Web Audio the element volume carries the level");
  output.setLevel(true, 0.9);
  check(audio.volume === 0, "mute sets level 0");
  output.setLevel(false, "bad");
  check(audio.volume === 0.7, "invalid volume falls back to the default level");
  output.setLevel(false, 4);
  check(audio.volume === 1, "volume is clamped to 1");
}
{
  // Simulated Web Audio (iOS-like): gain carries the level, routed elements stay at 1.
  let resumed = 0;
  class FakeContext {
    constructor() { this.state = "suspended"; this.destination = {}; }
    createGain() { return { gain: { value: 1 }, connect() {} }; }
    createMediaElementSource() { return { connect() {} }; }
    resume() { resumed += 1; this.state = "running"; return Promise.resolve(); }
  }
  globalThis.window = { AudioContext: FakeContext };
  const output = createDraftAudioOutput();
  const sounds = [element(), element(), element(), element()];
  sounds.forEach((audio) => output.register(audio));
  output.setLevel(false, 0.9);
  output.unlock();
  check(output.isRouted && sounds.every((audio) => output.isElementRouted(audio)), "all four sounds routed through the gain node after a gesture");
  output.setLevel(false, 0.2);
  check(sounds.every((audio) => audio.volume === 1), "routed elements are held at volume 1 (iOS ignores element volume)");
  await output.prepare();
  check(resumed >= 1, "a suspended audio context is resumed before playback");
  check(output.level === 0.2, "gain level follows the slider");
  output.setLevel(true, 0.2);
  check(output.level === 0, "mute sets the gain to 0");
  delete globalThis.window;
}
check(/draftAudioOutputRef\.current\.setLevel\(soundsMuted, soundVolume\)/.test(draft), "Draft.jsx applies the saved mute and volume to the shared output");
check(/\[draftPickSoundRef\.current, onTheClockSoundRef\.current, tradeSoundRef\.current, tradeOfferSoundRef\.current\]\.forEach\(audio => draftAudioOutputRef\.current\.register\(audio\)\)/.test(draft), "Draft.jsx registers all four LBHT sounds");
check(/await draftAudioOutputRef\.current\.prepare\(\)/.test(draft), "the audio queue prepares the output before each sound");
check(/draftAudioOutputRef\.current\.unlock\(\)/.test(draft), "the first user interaction unlocks Web Audio");
check(!/audio\.volume = (soundsMuted|p32AudioSettingsRef)/.test(draft), "no direct element-volume writes remain in Draft.jsx");

// ---- B. Position filters (BETA-09B3E owner designations) -------------------------------------
const match = groups.prospectMatchesPositionFilter;
check(["OG", "G", "C", "OC", "OL", "IOL"].every((p) => match(p, "IOL")), "IOL is the combined interior filter (guards, centers, generic IOL/OL)");
check(["OG", "G", "LG", "RG"].every((p) => match(p, "OG")) && !match("C", "OG") && !match("OT", "OG"), "OG lists guards only");
check(["C", "OC"].every((p) => match(p, "C")) && !match("OG", "C"), "C lists centers only");
check(["OT", "T", "LT", "RT"].every((p) => match(p, "OT")) && !match("OT", "IOL") && !match("OG", "OT"), "OT lists tackles only");
check(match("EDGE", "EDGE") && !match("DE", "EDGE") && !match("OLB", "EDGE"), "EDGE lists recorded edge defenders, not every DE or OLB");
check(match("DE", "DE") && !match("EDGE", "DE"), "DE is preserved as its own category");
check(["DT", "DL", "NT"].every((p) => match(p, "DT")) && !match("EDGE", "DT"), "DT lists interior DL");
check(match("OLB", "LB") && match("LB", "LB"), "LB keeps OLB and LB");
check(match("DB", "CB") && match("DB", "S"), "generic DB appears under CB and S");
check(match({ position: "OT", secondaryPositions: ["OG"] }, "OG") && match({ position: "OT", secondaryPositions: ["OG"] }, "IOL") && match({ position: "OT", secondaryPositions: ["OG"] }, "OT"), "a secondary position adds a filter without a second record");
check(match({ position: "DE", secondary_positions: "EDGE" }, "EDGE"), "secondary positions accept the API's snake_case string form");
check(match("WR", "ALL") && match("WR", "") && !match("WR", "TE"), "ALL matches everything; other groups stay exact");
const options = groups.buildPositionFilterOptions([{ position: "QB" }, { position: "OG" }]).map((o) => o.value);
check(["EDGE", "IOL", "OG", "C", "DE", "DT", "LB", "OT"].every((v) => options.includes(v)), "the position menu always offers OT, IOL, OG, C, EDGE, DE, DT and LB");
check(options.indexOf("OT") < options.indexOf("IOL") && options.indexOf("IOL") < options.indexOf("OG") && options.indexOf("OG") < options.indexOf("C") && options.indexOf("C") < options.indexOf("EDGE"), "menu order: OT, IOL, OG, C, EDGE");
check(!options.includes("K") && groups.buildPositionFilterOptions([{ position: "K" }]).some((o) => o.value === "K"), "specialist filters appear only when the pool has specialists");
check(groups.prospectPositionGroup("OG") === "IOL" && groups.prospectPositionGroup("C") === "IOL" && groups.prospectPositionGroup("DE") === "EDGE" && groups.prospectPositionGroup("DL") === "DT", "comparison groups: OG/C->IOL, DE->EDGE, DL->DT");
const counts = groups.countByPositionFilter([{ position: "OG" }, { position: "C" }, { position: "OT", secondaryPositions: ["OG"] }, { position: "EDGE" }]);
check(counts.IOL === 3 && counts.OG === 2 && counts.C === 1 && counts.OT === 1 && counts.EDGE === 1, "per-filter counts reconcile with secondary positions");
check(/prospectMatchesPositionFilter\(player, positionFilter\.value\)/.test(draft), "the Big Board filters whole prospects (primary and secondary positions)");
check(/buildPositionFilterOptions\(players\)/.test(draft), "the Big Board menu is built from the shared position groups");
check(/prospectPositionGroup\(model\.player\.position\)===prospectPositionGroup\(models\[0\]\.player\.position\)/.test(comparison), "Prospect Comparison treats a position group as the same position");

// ---- Governed OL designations ----------------------------------------------------------------
const designations = await load("data/footballIntelligence/prospectCatalog/ProspectPositionDesignations.js");
const pool = await load("data/footballIntelligence/prospectCatalog/DraftableProspectPool.js").catch(() => null);
const entries = Object.values(designations.PROSPECT_POSITION_DESIGNATIONS);
// BETA-13 Gate 5 (V49): owner-approved front-seven designations join the OL set. OL entries
// keep the original contract; defensive entries carry an approved basis and dated evidence.
const FRONT_SEVEN = new Set(["DT", "DE", "EDGE"]);
const isDefensive = (d) => FRONT_SEVEN.has(d.position) || d.secondaryPositions.some((p) => FRONT_SEVEN.has(p));
const olEntries = entries.filter((d) => !isDefensive(d));
const defensiveEntries = entries.filter(isDefensive);
check(olEntries.every((d) => d.evidence.length >= 1 && d.basis && (d.position === null || ["OT", "OG", "C"].includes(d.position))), "every OL designation is OT/OG/C (or secondary-only) and cites evidence");
check(olEntries.every((d) => d.secondaryPositions.every((p) => ["OT", "OG", "C", "IOL"].includes(p) && p !== d.position)), "OL secondary positions are OL designations distinct from the primary");
check(defensiveEntries.length === 17 && defensiveEntries.every((d) => d.evidence.length >= 1 && (d.position === null || d.position === "DT") && d.secondaryPositions.every((p) => ["DE", "EDGE", "DT"].includes(p) && p !== d.position)), "front-seven designations: 7 primary DT and 10 secondary-only DE/EDGE/DT, each with evidence");
check(Object.keys(designations.HELD_PROSPECT_POSITION_DESIGNATIONS || {}).some((k) => k.includes("brewu")) && !designations.PROSPECT_POSITION_DESIGNATIONS["app-prospect:2027:francis-brewu"], "Francis Brewu's primary-position change is held, not applied");
const applied = designations.applyProspectPositionDesignation({ id: 9, name: "Melvin Siani", position: "OL", application_prospect_ref: "app-prospect:2027:melvin-siani" });
check(applied.position === "OT" && applied.recordedPosition === "OL" && applied.id === 9, "a generic school OL label resolves to OT and keeps the recorded label as provenance");
check(designations.applyProspectPositionDesignation({ id: 1, name: "X", position: "WR", application_prospect_ref: "app-prospect:2027:nobody" }).position === "WR", "prospects without a designation are unchanged");
const poolSource = readFileSync(path.join(src, "data", "footballIntelligence", "prospectCatalog", "DraftableProspectPool.js"), "utf8");
check(/withPositionDesignation\(applyIdentityToRuntimePlayer\(/.test(poolSource), "the draftable pool applies designations after identity verification");

// ---- Scrolling (BETA-09B3E) ------------------------------------------------------------------
const polish = readFileSync(path.join(src, "styles", "p28-draft-room-polish.css"), "utf8");
const active = readFileSync(path.join(src, "styles", "p28-active.css"), "utf8");
check(!/html:has\(\.p28-app-shell\.is-draft\)[^{]*\{[^}]*overflow:\s*hidden/.test(polish), "the late-loading polish stylesheet no longer locks html/body scrolling");
check(!/\.p28-app-shell\.is-draft\{height:100dvh/.test(polish) && !/\.p28-doc\{height:100%/.test(polish), "no superseded fixed-height shell or document containment remains in the polish stylesheet");
check(/P35-R4 DESKTOP VISUAL SCALE[\s\S]*html:has\(\.p28-app-shell\.is-draft\)[\s\S]*overflow:\s*visible/.test(active), "the approved P35-R4 document-scroll rule is present");

// ---- CPU need matching for OL designations (BETA-09B3E, owner-authorized) --------------------
const fitEngine = await load("engines/TeamFitEngine.js");
const fitFor = (position, team) => fitEngine.getTeamFitMultiplier({ evaluatedPlayer: { position, name: "Check" }, team, teamAIProfile: {}, pick: { round: 1 }, positionsDrafted: new Set() });
const sameNeed = (a, b) => ["combinedNeedMultiplier", "needMultiplier", "currentNeedMultiplier", "positionPreferenceMultiplier"].every((k) => a[k] === b[k]);
const fitTeams = [{ name: "Chargers", abbreviation: "LAC" }, { name: "Ravens", abbreviation: "BAL" }, { name: "Bears", abbreviation: "CHI" }];
check(fitTeams.every((team) => ["OG", "G", "C", "OL"].every((p) => sameNeed(fitFor(p, team), fitFor("IOL", team)))), "CPU: guards, centers and generic OL meet the same team need as IOL");
check(fitTeams.every((team) => ["LT", "RT", "T"].every((p) => sameNeed(fitFor(p, team), fitFor("OT", team)))), "CPU: LT/RT/T meet the same team need as OT");
check(fitEngine.needPositionFor("WR") === "WR" && fitEngine.needPositionFor("EDGE") === "EDGE" && fitEngine.needPositionFor("DE") === "DE", "CPU: non-OL positions are unchanged by the need mapping");
check(fitFor("OG", fitTeams[0]).duplicatePositionMultiplier === 1 && fitEngine.getTeamFitMultiplier({ evaluatedPlayer: { position: "C" }, team: fitTeams[0], teamAIProfile: {}, pick: { round: 1 }, positionsDrafted: new Set(["OG"]) }).duplicatePositionMultiplier < 1, "CPU: a drafted guard counts as a drafted interior lineman");
const decisionSource = readFileSync(path.join(src, "data", "sportsIntelligence", "draft", "SportsDraftDecisionEngine.js"), "utf8");
check(/\["OL", "OG", "G", "LG", "RG", "C", "OC"\]\.includes\(position\)\) return "IOL"/.test(decisionSource), "decision summaries and drafted-position sets map OG/C/OL to IOL");
check(/positionalPriorities\?\.\[needPositionFor\(evaluatedPlayer\.position\)\]/.test(readFileSync(path.join(src, "engines", "DraftBoardEngine.js"), "utf8")), "team positional priorities use the need position");

// ---- Restart when in-place restart is unavailable (BETA-09B3E) --------------------------------
check(/IN_PLACE_RESTART_UNAVAILABLE = \[\/durable ownership baselines are not active\/i, \/pre-simulation ownership baseline is unavailable\/i\]/.test(draft) && /error\?\.response\?\.status === 409/.test(draft), "Restart recognizes only the two backend 'no ownership baseline' refusals");
check(/if \(!isInPlaceRestartUnavailable\(restartError\)\) throw restartError;\s*await startReplacementDraft\(\);\s*return;/.test(draft), "any other restart failure keeps the reload-from-backend safeguard");
check(/lbhtApi\.post\(`\/mock_drafts\/bootstrap`, \{\s*name: draft\.name \|\| "Mock Draft",\s*num_rounds: draft\.num_rounds,\s*year: draft\.year,\s*user_team_ids: userControlledTeams,\s*draft_mode: draftMode,/.test(draft), "the fresh draft keeps the same name, rounds, year, teams and mode");
check(/writeDraftSettings\(replacementId, \{ draftMode, autoPickDelay(, tradeOffers: tradeOfferPreference)? \}\)[\s\S]{0,80}window\.location\.assign\(`\/draft\/\$\{replacementId\}`\)/.test(draft), "the fresh draft keeps the speed and opens in place of the old one");
check(!/startReplacementDraft[\s\S]{0,1500}(lbhtApi\.delete|\/restart`)/.test(draft.slice(draft.indexOf("const startReplacementDraft"), draft.indexOf("const confirmRestartDraft"))), "the original draft is never deleted or modified by the fallback");

console.log(failures ? `RESULT: FAIL (${failures})` : "RESULT: PASS");
process.exit(failures ? 1 : 0);
