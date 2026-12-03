// BETA-09B3E browser-level acceptance for the Draft Operations Center (read-only).
//
// Paste into the page console (or a browser automation `evaluate`) on an open draft room of the
// RELEASE BUILD, then call: await runBeta09B3EBrowserAcceptance()
// It drives the rendered controls (position dropdown, sort, page size, pagination) and the real
// scroll containers, and records expected vs observed values. It never drafts, queues or trades.
//
// Expected position counts are computed independently of the application helpers: every available
// prospect is read from the rendered Big Board under ALL, then classified with the table below plus
// the governed secondary positions (BETA-09B3E designations).
async function runBeta09B3EBrowserAcceptance({ settleMs = 450 } = {}) {
  const LABELS = {
    QB: ["QB"], RB: ["RB", "HB", "FB"], WR: ["WR"], TE: ["TE"],
    OT: ["OT", "T", "LT", "RT"], IOL: ["IOL", "OL", "OG", "G", "LG", "RG", "C", "OC"], OG: ["OG", "G", "LG", "RG"], C: ["C", "OC"],
    EDGE: ["EDGE", "ED"], DE: ["DE"], DT: ["DT", "DL", "NT", "IDL", "DI"], LB: ["LB", "ILB", "MLB", "OLB"],
    CB: ["CB", "DB"], S: ["S", "FS", "SS", "SAF", "DB"], K: ["K", "PK"], P: ["P"], LS: ["LS"],
  };
  const SECONDARY = {
    "Anthonie Knapp": ["OG"], "Austin Siereveld": ["IOL"], "Carter Smith": ["IOL"], "Cayden Green": ["IOL"],
    "McKale Boley": ["OG"], "Anthony Donkoh": ["OG"], "Wilkin Formby": ["OG"], "Samson Okunlola": ["OT"],
    "Joe Brunner": ["OT"], "Greg Johnson": ["C"], "Justin Evans": ["OG"], "Coen Echols": ["C"],
  };
  const REQUIRED_OPTIONS = ["ALL", "QB", "RB", "WR", "TE", "OT", "IOL", "OG", "C", "EDGE", "DE", "DT", "LB", "CB", "S"];
  const results = [];
  const record = (name, expected, observed, pass = JSON.stringify(expected) === JSON.stringify(observed)) => { results.push({ name, expected, observed, pass }); return pass; };
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const $ = (selector, root = document) => root.querySelector(selector);
  const select = (label) => $(`select[aria-label="${label}"]`);
  const missingControls = new Set();
  const setSelect = async (label, value) => {
    const element = select(label);
    if (!(element instanceof HTMLSelectElement)) {
      // Record a failure instead of throwing, so an older build still reports every other check.
      if (!missingControls.has(label)) { missingControls.add(label); record(`[${innerWidth}x${innerHeight}] "${label}" control is rendered`, true, false); }
      return false;
    }
    if (![...element.options].some((option) => option.value === value)) { record(`[${innerWidth}x${innerHeight}] "${label}" offers ${value}`, true, false); return false; }
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set;
    setter.call(element, value);
    element.dispatchEvent(new Event("change", { bubbles: true }));
    await wait(settleMs);
    return true;
  };
  const list = () => $(".p28-board-list");
  const total = () => Number(($(".p28-board-pane header")?.innerText.match(/(\d+)\s*$/) || [])[1]);
  const rows = () => [...list().querySelectorAll("article")].map((row) => ({ name: row.querySelector(".p29-prospect-name strong")?.textContent.trim(), position: row.querySelector(".p28-prospect-id > i")?.textContent.trim().toUpperCase(), rank: Number(row.querySelector(".p28-rank")?.textContent) }));
  const nextButton = () => [...list().closest(".p28-board-pane").querySelectorAll("button")].find((button) => button.textContent.trim() === "Next");
  const allPages = async () => {
    const collected = [];
    for (let guard = 0; guard < 40; guard += 1) {
      collected.push(...rows());
      const next = nextButton();
      if (!next || next.disabled) break;
      next.click();
      await wait(settleMs);
    }
    return collected;
  };
  const viewport = `${innerWidth}x${innerHeight}`;
  const mobile = innerWidth < 761;

  // ---- Scrolling ----------------------------------------------------------------------------
  const html = getComputedStyle(document.documentElement).overflowY;
  const body = getComputedStyle(document.body).overflowY;
  record(`[${viewport}] html/body do not lock page scrolling`, "not hidden", html === "hidden" || body === "hidden" ? `html ${html}, body ${body}` : "not hidden");
  const scroller = document.scrollingElement;
  const range = scroller.scrollHeight - scroller.clientHeight;
  const workspace = $(".p28-workspace-pane") || $(".p28-workspace-content");
  const boardPane = $(".p28-board-pane");
  const lowestBottom = Math.max(boardPane?.getBoundingClientRect().bottom || 0, workspace?.getBoundingClientRect().bottom || 0) + scroller.scrollTop;
  const needsDocumentScroll = lowestBottom > innerHeight + 2;
  record(`[${viewport}] document can scroll when content exceeds the viewport`, true, !needsDocumentScroll || range > 0);
  scroller.scrollTop = range;
  await wait(150);
  const reachedBottom = Math.abs(scroller.scrollTop - range) <= 2;
  const lowestVisible = Math.max(boardPane?.getBoundingClientRect().bottom || 0, workspace?.getBoundingClientRect().bottom || 0) <= innerHeight + 2;
  record(`[${viewport}] scrolling reaches the bottom of the Big Board and workspace`, true, reachedBottom && lowestVisible);
  scroller.scrollTop = 0;
  for (const [name, element] of [["Big Board list", list()], ["Workspace content", $(".p28-workspace-content")]]) {
    if (!element || element.scrollHeight <= element.clientHeight + 2) { record(`[${viewport}] ${name} scrolls internally when it overflows`, "n/a", "n/a"); continue; }
    element.scrollTop = 200;
    await wait(60);
    record(`[${viewport}] ${name} scrolls internally when it overflows`, true, element.scrollTop > 0);
    element.scrollTop = 0;
  }

  // ---- Position menu (rendered) -------------------------------------------------------------
  const options = [...(select("Filter position")?.options || [])].map((option) => option.value);
  record(`[${viewport}] rendered position dropdown offers EDGE, IOL, OG, C, DE, DT, LB and OT`, [], REQUIRED_OPTIONS.filter((value) => !options.includes(value)));
  record(`[${viewport}] menu order OT < IOL < OG < C < EDGE < DE < DT < LB`, true, ["OT", "IOL", "OG", "C", "EDGE", "DE", "DT", "LB"].every((value, index, array) => index === 0 || options.indexOf(array[index - 1]) < options.indexOf(value)));

  // ---- Full available inventory under ALL ---------------------------------------------------
  await setSelect("Filter position", "ALL");
  await setSelect("Sort prospects", "market");
  await setSelect("Prospects per page", "100");
  const inventory = await allPages();
  const available = total();
  record(`[${viewport}] ALL lists every available prospect across pages`, available, inventory.length);
  const classify = (prospect, filter) => LABELS[filter].includes(prospect.position) || (SECONDARY[prospect.name] || []).some((position) => LABELS[filter].includes(position));
  const expected = Object.fromEntries(options.filter((value) => value !== "ALL").map((filter) => [filter, inventory.filter((prospect) => classify(prospect, filter)).length]));

  // ---- Every filter: observed count and membership ------------------------------------------
  const observed = {};
  for (const filter of Object.keys(expected)) {
    await setSelect("Filter position", filter);
    const shown = await allPages();
    observed[filter] = total();
    const stray = shown.filter((prospect) => !classify(prospect, filter)).map((prospect) => `${prospect.name} (${prospect.position})`);
    record(`[${viewport}] ${filter}: count matches the available inventory`, expected[filter], observed[filter]);
    record(`[${viewport}] ${filter}: every listed prospect belongs to the filter`, [], stray.slice(0, 5));
    if (filter === "EDGE") record(`[${viewport}] EDGE returns edge defenders`, true, observed.EDGE > 0);
    if (filter === "IOL") record(`[${viewport}] IOL returns guards and centers (more than one prospect)`, true, observed.IOL > 1 && shown.some((p) => LABELS.OG.includes(p.position)) && shown.some((p) => LABELS.C.includes(p.position)));
  }

  // ---- Sorting across the entire filtered pool ----------------------------------------------
  await setSelect("Filter position", "ALL");
  await setSelect("Sort prospects", "name");
  const byName = (await allPages()).map((prospect) => prospect.name);
  const sortedNames = [...byName].sort((a, b) => a.localeCompare(b));
  record(`[${viewport}] name sort orders the whole pool before pagination`, true, byName.length === available && byName.every((name, index) => name === sortedNames[index]));
  await setSelect("Sort prospects", "market");
  const ranks = (await allPages()).map((prospect) => prospect.rank).filter(Number.isFinite);
  record(`[${viewport}] market sort is ascending across all pages`, true, ranks.every((rank, index) => index === 0 || rank >= ranks[index - 1]));
  const ogFiltered = await setSelect("Filter position", "OG");
  await setSelect("Sort prospects", "name");
  const ogNames = (await allPages()).map((prospect) => prospect.name);
  record(`[${viewport}] sorting applies within a filter across all pages`, true, ogFiltered && ogNames.every((name, index) => index === 0 || ogNames[index - 1].localeCompare(name) <= 0));

  // Restore the default view.
  await setSelect("Filter position", "ALL");
  await setSelect("Sort prospects", "market");
  await setSelect("Prospects per page", "25");
  scroller.scrollTop = 0;

  const failed = results.filter((result) => !result.pass);
  return { contract: "Beta09B3EBrowserAcceptance", url: location.href, viewport, mobile, availableProspects: available, expectedCounts: expected, observedCounts: observed, checks: results.length, failed: failed.length, results };
}
