// LBHT MDS BETA-10 regression checks. Exits nonzero on any failure.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";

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
let failures = 0;
const check = (ok, label) => { if (!ok) failures += 1; console.log(`${ok ? "PASS" : "FAIL"}  ${label}`); };
const draft = readFileSync(path.join(src, "pages", "Draft.jsx"), "utf8");
const load = (relative) => import(pathToFileURL(path.join(src, relative)).href);
const engine = await load("engines/tradeIntelligence/MDSTradeIntelligenceEngine.js");
const pacing = await load("engines/tradeIntelligence/MDSTradeMarketPacing.js");
const settings = await load("utils/draftSessionSettings.js");
const { tradeValueVerdict } = await load("components/draftOperations/tradePresentation.js");

// ---- Package A: durable transactions -----------------------------------------------------------
check(/metadata\.pickNumber \|\| picks\.find\(\(pick\) => String\(pick\.id\) === String\(asset\.asset_ref\)\)\?\.draft_pick\?\.pick_number \|\| asset\.asset_ref/.test(draft), "A: restart history names a selection by its pick number, not the record id");
check(/transaction_uid/.test(draft) && /initiator_type/.test(draft), "A: trades carry a transaction UID and initiator type");

// ---- Package B: trade intelligence -------------------------------------------------------------
const chartBody = draft.slice(draft.indexOf("const tradeValueChart = {"), draft.indexOf("};", draft.indexOf("const tradeValueChart = {")) + 2);
const chart = Function(chartBody.replace("const tradeValueChart =", "return"))();
const pk = (n, round) => ({ id: n, draft_pick: { pick_number: n, round }, isFuturePick: false });
const nick = (id, name) => ({ id, name });
const evalUser = (give, get, cpuName) => engine.evaluateMDSTrade(give, get, chart, { userTeam: nick(1, "Titans"), cpuTeam: nick(2, cpuName), availablePlayers: [], proposalInitiator: "USER" });
const eagles = evalUser([pk(20, 1), pk(84, 3)], [pk(14, 1)], "Eagles");
check(eagles.teamContextAssessment.cpu.abbreviation === "PHI" && eagles.teamContextAssessment.cpu.historicalPrior.sample > 0 && eagles.teamContextAssessment.cpu.needs.length > 0, "B: a nickname-only team record resolves its franchise, trade history and needs");
check(engine.withMDSFranchiseCode({ id: 7 }).abbreviation === undefined && engine.withMDSFranchiseCode({ id: 7, name: "7" }).abbreviation === undefined, "B: franchise resolution never guesses from a numeric id");
// Picks 40/72 for 33: compute the chart edge, then find teams that accept a near-fair package.
const fairAccepting = ["Eagles", "Bears", "Jets", "Rams", "Lions", "Browns", "Titans", "Ravens"].map((name) => evalUser([pk(41, 2), pk(100, 4)], [pk(33, 2)], name)).filter((e) => Math.abs(e.marketAssessment.cpuEdgePercent) <= 2);
check(fairAccepting.length > 0 && fairAccepting.some((e) => e.acceptedByCpu), "B: a Fair-labelled user move-up can be accepted");
const lowball = ["Eagles", "Bears", "Jets", "Rams", "Lions", "Browns", "Ravens"].map((name) => evalUser([pk(45, 2)], [pk(33, 2)], name));
check(lowball.every((e) => e.marketAssessment.cpuEdgePercent < -5 && !e.acceptedByCpu), "B: an underpaying user move-up is still rejected (anti-exploitation)");
const top10 = evalUser([pk(12, 1)], [pk(8, 1)], "Bears");
check(!top10.acceptedByCpu && top10.leverageAssessment.requiredCpuEdgePercent >= 3, "B: top-10 picks keep a premium requirement");
check(eagles.acceptedByCpu === false ? tradeValueVerdict(eagles, "Eagles") === "Rejected" : true, "B: a declined offer never reads Fair");
const accepted = [eagles, ...fairAccepting].find((e) => e.acceptedByCpu && Math.abs(e.marketAssessment.cpuEdgePercent) <= 2);
check(!accepted || tradeValueVerdict(accepted, "X") === "Fair Trade", "B: an accepted offer within 2% reads Fair Trade");
const engineSource = readFileSync(path.join(src, "engines", "tradeIntelligence", "MDSTradeIntelligenceEngine.js"), "utf8");
check(/requiredEdgePercent = cpuBestPick <= 10 \? 5 : cpuBestPick <= 32 \? 1\.5 : 0;/.test(engineSource) && /!userMovesUp &&\s*historicalMarket\.cpuThresholdAdjustment !== 0/.test(engineSource), "B: CPU trade-down baseline is the completed-trade median, not stacked premiums");
check(/cpuGivesValue >= userGivesValue/.test(engineSource) && /percentDifference <= legacyMarketTolerancePercent/.test(engineSource), "B: bilateral market safeguards are unchanged");

// ---- Package B/C: pacing ------------------------------------------------------------------------
check(Math.abs(Object.values(pacing.HISTORICAL_DRAFT_TRADE_RATE_BY_ROUND).reduce((a, b) => a + b, 0) * 32 - 27.2) < 0.2, "B: CPU-to-CPU pacing uses the 2016-2025 rate (27.2 trades per draft)");
const windows = Array.from({ length: 4000 }, (_, i) => pacing.autonomousTradeWindowOpen({ sessionKey: 900 + (i % 40), pickId: i, round: 1 })).filter(Boolean).length / 4000;
check(windows > 0.12 && windows < 0.2, `B: round-1 trade window opens at the historical rate (${(windows * 100).toFixed(1)}%)`);
check(pacing.autonomousTradeWindowOpen({ sessionKey: 5, pickId: 9, round: 2 }) === pacing.autonomousTradeWindowOpen({ sessionKey: 5, pickId: 9, round: 2 }), "B: the trade window is deterministic for a draft and pick");
check(/if \(!autonomousTradeWindowOpen\(\{ sessionKey: (?:draftId|variationSessionKey), pickId: onClockPick.id, round: onClockPick\.draft_pick\?\.round \}\)\) return null;/.test(draft), "B: the Draft Room gates CPU-to-CPU searches with the pacing window");
check(pacing.defaultTradeOfferPreference("broadcast") === "show" && pacing.defaultTradeOfferPreference("standard") === "show" && pacing.defaultTradeOfferPreference("express") === "silent" && pacing.defaultTradeOfferPreference("auto") === "disabled", "C: mode defaults Show/Show/Silent/Disable");
const offer = (club, anchor, id) => ({ id, fromTeam: { id: club }, anchorAssetId: anchor });
const rejected = new Map([[pacing.incomingOfferFamily(offer(4, 11, "a")), 20]]);
check(pacing.filterSuppressedOffers([offer(4, 11, "b"), offer(5, 11, "c")], rejected, 24).map((o) => o.id).join() === "c" && pacing.filterSuppressedOffers([offer(4, 11, "b")], rejected, 28).length === 1, "C: a rejected club waits 8 picks before re-offering for the same pick");
const families = new Set([pacing.incomingOfferFamily(offer(4, 11, "x"))]);
check(pacing.selectOfferAnnouncement({ offers: [offer(4, 11, "y")], announcedFamilies: families, currentPickNumber: 30, lastAnnouncementPick: 1 }).offer === null, "C: a reshuffled package from the same negotiation is not re-announced");
check(pacing.selectOfferAnnouncement({ offers: [offer(6, 11, "z")], announcedFamilies: new Set(), currentPickNumber: 31, lastAnnouncementPick: 30 }).waiting === 1 && pacing.selectOfferAnnouncement({ offers: [offer(6, 11, "z")], announcedFamilies: new Set(), currentPickNumber: 33, lastAnnouncementPick: 30 }).offer?.id === "z", "C: popups are at least 3 picks apart");
check(pacing.incomingOfferExpiryPick([{ draft_pick: { pick_number: 40 } }, { draft_pick: { pick_number: 12 } }, { isFuturePick: true, draft_pick: { round: 1 } }]) === 12, "C: an offer expires at its first current-year pick");

// ---- Package C: preference persistence and wiring ----------------------------------------------
const mem = new Map(); const store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
settings.writeDraftSettings("d1", { draftMode: "standard", autoPickDelay: 800, tradeOffers: "silent" }, store);
check(settings.readDraftSettings("d1", store).tradeOffers === "silent", "C: the preference is saved with the draft (refresh, pause/resume)");
mem.set("lbht:draft-settings:v1:old", JSON.stringify({ draftMode: "express", autoPickDelay: 350 }));
check(settings.readDraftSettings("old", store).tradeOffers === "silent", "C: drafts saved before BETA-10 get their mode default");
settings.writeDraftSettings("d2", { draftMode: "auto", autoPickDelay: 350, tradeOffers: "show" }, store);
check(settings.readDraftSettings("d2", store).tradeOffers === "disabled", "C: Auto never receives interactive offers");
check(settings.resolveDraftSettings("new", { draftMode: "broadcast", autoPickDelay: 8000, tradeOffers: "disabled" }, store).tradeOffers === "disabled", "C: a new draft takes the Draft Configuration choice");
check(/writeDraftSettings\(replacementId, \{ draftMode, autoPickDelay, tradeOffers: tradeOfferPreference \}\)/.test(draft) && /writeDraftSettings\(draftId, \{ draftMode, autoPickDelay, tradeOffers: tradeOfferPreference \}\)/.test(draft), "C: the preference survives Restart (fresh-draft fallback) and in-place restarts");
check(/if \(!draft \|\| autoMode \|\| tradeOfferPreference === "disabled"\) return \[\];/.test(draft), "C: Disable stops CPU-initiated offers to the user's teams");
check(/if \(tradeOfferPreferenceRef\.current !== "show"\) return;/.test(draft), "C: Silent offers raise no popup, sound or pause");
check(/!\(audio === tradeOfferSoundRef\.current && tradeOfferPreferenceRef\.current !== "show"\)/.test(draft), "C: a queued offer sound is dropped after leaving Show");
check(/if \(tradeOfferPreference !== "show"\) setTradeOfferNotice\(null\);/.test(draft) && draft.indexOf("previousTradeOfferPreferenceRef") < draft.indexOf("const currentIds = new Set(incomingTradeOffers"), "C: a preference change closes the open popup before announcements re-run");
check(/const announceTrade = draftMode === "broadcast" \|\| !autonomous;/.test(draft), "C: CPU-to-CPU announcements stay Broadcast-only");
check(/setRejectedOfferFamilies\(\(current\) => new Map\(current\)\.set\(incomingOfferFamily\(offer\)/.test(draft), "C: rejecting an offer starts the club's cooldown");
const landing = readFileSync(path.join(src, "components", "p28", "P28LandingPage.jsx"), "utf8");
const room = readFileSync(path.join(src, "components", "p28", "P28DraftOperationsCenter.jsx"), "utf8");
const center = readFileSync(path.join(src, "components", "draftOperations", "TradeOperationsCenter.jsx"), "utf8");
check(/data-tour="draft-offers"/.test(landing) && /target: "draft-offers"/.test(landing), "C: Draft Configuration offers the preference (with a tour step)");
check(/aria-label="Incoming trade offers"/.test(room), "C: the Draft Room has an in-draft offers preference");
check(/Available until Pick \$\{offer\.expiresAtPick\}/.test(center) && /Silent offers: new offers wait here/.test(center), "C: Trade Center shows availability, expiry and the Silent/Disabled state");

// ---- Package D: Contributor Studio -------------------------------------------------------------
const guide = await load("components/scouting/scoutingReportGuide.js");
const tutorials = await load("components/tutorial/tutorialPreferences.js");
const studio = readFileSync(path.join(src, "pages", "ContributorScoutingWorkspace.jsx"), "utf8");
const scoutingAdmin = readFileSync(path.join(src, "pages", "ContributorScoutingAdmin.jsx"), "utf8");
const allowlists = ["LBHTApiRouter.js", "LBHTDraftApiClient.js"].map((name) => readFileSync(path.join(src, "auth", name), "utf8"));
const backendWorkflow = readFileSync(path.join(here, "..", "..", "backend", "apps", "contributor_workflow.py"), "utf8");
const serverRequired = backendWorkflow.match(/CONTRIBUTOR_REQUIRED_SECTIONS = \(([^)]*)\)/)?.[1].match(/"([a-z_]+)"/g)?.map((value) => value.replaceAll('"', "")) || [];
check(JSON.stringify(serverRequired) === JSON.stringify([...guide.REQUIRED_SECTION_KEYS]) && guide.REPORT_SECTIONS.filter((row) => row.required).map((row) => row.key).join() === serverRequired.join(), "D: required sections match the server's submission rule");
const blank = { application_prospect_ref: "", title: "", sections: {}, publication_permission: false };
const full = { application_prospect_ref: "app-prospect:2027:x", title: "T", sections: { overview: "a", strengths: "b", development_areas: "c" }, publication_permission: true };
check(!guide.reportCompleteness(blank).ready && !guide.reportCompleteness(blank).canSaveDraft && guide.reportCompleteness(full).ready, "D: checklist blocks submission until required items are complete");
check(!guide.reportCompleteness({ ...full, grade_value: "7" }).ready && guide.reportCompleteness({ ...full, grade_value: "7", grade_scale: "1-10" }).ready && !guide.reportCompleteness({ ...full, publication_permission: false }).ready, "D: a grade needs its scale; submission needs publication permission");
check(["OT", "OG", "C", "EDGE", "ER", "DT", "NT", "S", "DB", "K"].map((position) => guide.positionGroup(position)).join() === "OT,IOL,IOL,EDGE,EDGE,DL,DL,S,S,ST" && guide.positionTraitGuide("QB").prompts.length >= 3 && guide.positionTraitGuide("XYZ") === null, "D: position-specific prompts (OT separate from guard/center; EDGE separate from interior DL)");
// BETA-11 expanded both tours and versioned them v2 (offered once more to members who saw v1).
check(/^contributor-studio\.v[12]$/.test(tutorials.TUTORIAL_IDS.CONTRIBUTOR_STUDIO) && /^scouting-admin\.v[12]$/.test(tutorials.TUTORIAL_IDS.SCOUTING_ADMIN), "D: Studio and Administration tutorials are registered");
check(/LBHTTourPrompt open=\{tutorial\.shouldPrompt/.test(studio) && /data-tour="studio-help"/.test(studio) && /LBHTTourPrompt open=\{tutorial\.shouldPrompt/.test(scoutingAdmin) && /data-tour="admin-help"/.test(scoutingAdmin), "D: first-visit tutorials with a persistent Tutorial button on both pages");
check(/TUTORIAL_IDS\.CONTRIBUTOR_STUDIO/.test(studio) && !/TUTORIAL_IDS\.SCOUTING_ADMIN/.test(studio) && /TUTORIAL_IDS\.SCOUTING_ADMIN/.test(scoutingAdmin) && !/\/admin\/scouting/.test(studio), "D: contributor and administrator workflows stay separate");
check(/\/contributor\/scouting\/prospects/.test(studio) && allowlists.every((text) => text.includes("(?:me|prospects)") && text.includes("submit|retract|withdraw|revisions")), "D: Studio limits selection to the server's inventory; both API allowlists carry the new routes");
check(!/\/(publish|archive|unpublish)`/.test(studio) && /raise HTTPException\(status_code=403, detail="Action is not available to contributors"\)/.test(backendWorkflow), "D: contributors cannot publish or archive (UI and server)");

console.log(failures ? `RESULT: FAIL (${failures})` : "RESULT: PASS");
process.exit(failures ? 1 : 0);
