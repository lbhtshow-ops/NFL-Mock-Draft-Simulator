// LBHT MDS BETA-13 Gate 5 Package G: incoming-offer "Disable" control and routine trade-save notice.
// Usage (from frontend/): node scripts/runBeta13Gate5TradePolishChecks.mjs   Exit 1 on any failure.
import path from "node:path";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(path.join(root, "src", rel), "utf8");
const load = (rel) => import(pathToFileURL(path.join(root, "src", rel)).href);

const notice = read("components/p28/P28TradeOfferNotice.jsx");
const draft = read("pages/Draft.jsx");
const center = read("components/draftOperations/TradeOperationsCenter.jsx");
const ops = read("components/p28/P28DraftOperationsCenter.jsx");
const activeCss = read("styles/p28-active.css");
const workspaceCss = read("styles/lbht-trade-workspace.css");
const settings = await load("utils/draftSessionSettings.js");
const { ACCESS_TOKEN_TIMEOUT_MS } = await load("engines/draftRuntime/DraftSelectionLockPolicy.js");

const results = [];
const check = (ok, name) => results.push([Boolean(ok), name]);
const slice = (text, from, to) => text.slice(text.indexOf(from), text.indexOf(to, text.indexOf(from)));

// G1.1 Disable sits immediately after View offer and Not now, in the same action row.
const actions = slice(notice, '<div className="p28-trade-offer-actions">', "</div>");
const order = ["View offer", "Not now", "Disable"].map((label) => actions.indexOf(`>${label}</button>`));
check(order.every((i) => i > 0) && order[0] < order[1] && order[1] < order[2], "G1.1 Disable is the third button after View offer and Not now");

// G1.2 Not now only closes the current notification.
const offerNotice = slice(draft, "<P28TradeOfferNotice", "onView=");
check(/onDismiss=\{\(\) => setTradeOfferNotice\(null\)\}/.test(offerNotice), "G1.2 Not now closes only the current popup (no preference change)");

// G1.3 Disable closes the popup and switches this draft to Silent offers (popups off, offers kept).
check(/onDisable=\{\(\) => \{[\s\S]*?setTradeOfferNotice\(null\);[\s\S]*?setTradeOfferPreference\("silent"\);[\s\S]*?\}\}/.test(offerNotice), "G1.3 Disable closes the popup and sets the Silent offers preference");
check(/tradeOfferPreference === "disabled"\) return \[\];/.test(draft) && !/tradeOfferPreference === "silent"\) return \[\]/.test(draft), "G1.3 Silent still generates and lists incoming offers (only Off stops generation)");
check(/if \(tradeOfferPreferenceRef\.current !== "show"\) return;/.test(draft), "G1.3 Silent raises no later offer popup");

// G1.4 The preference persists for this draft across refresh and workspace changes.
const mem = new Map();
const store = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
settings.writeDraftSettings("g5", { draftMode: "standard", autoPickDelay: 1500, tradeOffers: "silent" }, store);
check(settings.resolveDraftSettings("g5", { draftMode: "standard", tradeOffers: "show" }, store).tradeOffers === "silent", "G1.4 Silent survives a refresh (saved record wins over the creation-time state)");
check(/writeDraftSettings\(draftId, \{ draftMode, autoPickDelay, tradeOffers: tradeOfferPreference \}\)/.test(draft) && /const \[tradeOfferPreference, setTradeOfferPreference\] = useState/.test(draft), "G1.4 the preference is page state saved with the draft settings (workspace changes keep it)");

// G1.5 Re-enable through the existing Offers control; G1.6 the Draft Configuration choice is respected.
check(/<option value="show">Offers: Show<\/option>/.test(ops) && /onTradeOfferPreferenceChange=\{setTradeOfferPreference\}/.test(draft), "G1.5 the Draft Room Offers control turns popups back on");
check(settings.resolveDraftSettings("g6", { draftMode: "standard", tradeOffers: "disabled" }, { getItem: () => null, setItem() {} }).tradeOffers === "disabled", "G1.6 the Draft Configuration preference is the initial preference");

// G1.7 Other notifications are untouched; no mobile horizontal overflow.
// Owner decision (2026-12-19): the "Trade saved" pop-up was removed; rejections and failures keep theirs.
check(!/title: "Trade saved"/.test(draft) && /title: "Trade not completed"/.test(draft) && /title: "Trade rejected"/.test(draft), "G1.7 trade rejections and failures are unchanged; no 'Trade saved' pop-up");
check(/\.p28-trade-offer-actions\{[^}]*flex-wrap:wrap/.test(activeCss), "G1.7 the action row wraps on narrow screens (no horizontal overflow)");

// G2.1 The routine "Saving trade" notice is gone; a prolonged-save notice reuses the existing 15 s threshold.
check(!/message: "Saving ownership changes to the draft\."/.test(draft), "G2.1 the routine Saving trade notice is removed");
check(ACCESS_TOKEN_TIMEOUT_MS === 15000 && /window\.setTimeout\(\(\) => setTradeNotice\(\{[\s\S]{0,200}?taking longer than usual\."[\s\S]{0,20}?\}\), ACCESS_TOKEN_TIMEOUT_MS\)/.test(draft), "G2.1 a notice appears only when the save exceeds ACCESS_TOKEN_TIMEOUT_MS (15 s)");
check(/finally \{\s*window\.clearTimeout\(prolongedTradeTimer\);\s*if \(!autonomous\) setTradeProcessing\(false\);\s*tradeExecutionRef\.current = false;/.test(draft), "G2.1 the timer and processing state are cleared on success and failure");

// G2.2 Subtle processing state on the confirmation controls.
check(/ltw-submit" disabled=\{tradeProcessing\|\|/.test(center) && /aria-busy=\{tradeProcessing\|\|undefined\} onClick=\{onSubmit\}>\{tradeProcessing\?"Saving trade…":"Submit trade proposal"\}/.test(center), "G2.2 Submit trade proposal shows a busy, disabled state while saving");
check(/className="is-accept" disabled=\{tradeProcessing\}/.test(center) && /tradeProcessing=\{tradeProcessing\}/.test(draft), "G2.2 Accept offer shows the same state; Draft.jsx passes it to the Trade Center");
check(/button\[aria-busy="true"\]\{cursor:progress/.test(workspaceCss), "G2.2 busy controls use a subtle progress cursor and dimming");

// G2.3 Preserved guarantees around the save.
const submit = slice(draft, "setTradeProcessing(true)", "submitTradeNowRef.current = submitTradeNow;");
const before = slice(draft, "if (!freshEvaluation.acceptedByCpu)", "setTradeProcessing(true)");
check(/setPaused\(true\);/.test(before), "G2.3 the clock still holds (setPaused) before the save");
check(/transaction_uid: transactionUid/.test(submit) && /TRADE_COMMITTED/.test(submit), "G2.3 idempotent transaction id and backend-confirmed success are unchanged");
check(/userTradeSubmitRef\.current\) return;/.test(draft) && /tradeExecutionRef\.current = true;/.test(submit), "G2.3 duplicate-submission and in-flight guards are unchanged");
check(/draftRecoveryRequiredRef\.current = true;/.test(submit) && /recordTradeDiagnostic\("REQUEST_FAILED"/.test(submit), "G2.3 failure recovery and trade diagnostics are unchanged");

let failed = 0;
for (const [ok, name] of results) { console.log(`${ok ? "PASS" : "FAIL"}  ${name}`); if (!ok) failed++; }
console.log(`BETA-13 Gate 5 trade polish: ${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
