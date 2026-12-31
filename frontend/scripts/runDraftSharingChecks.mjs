// Share Draft: the pick list, grade and link for every site, and the rows of the results picture.
import assert from "node:assert/strict";
import { buildDraftClasses, buildDraftShareLinks, buildDraftShareText, composeDraftMessage } from "../src/utils/draftSharing.js";
import { draftShareImageRows } from "../src/utils/draftShareImage.js";

let passed = 0;
const check = (name, run) => { run(); passed += 1; console.log(`PASS ${name}`); };
const url = `https://draft.lbhtshow.com/shared-results/${"a".repeat(43)}`;
const ravens = { id: 1, name: "Ravens" };
const bears = { id: 2, name: "Bears" };
const pick = (id, team, name = `Player Number${id}`) => ({ id, team, player: { name, position: "EDGE", college: "Miami" }, draft_pick: { round: Math.ceil(id / 32), pick_number: id } });
const picks = [pick(61, ravens), pick(29, ravens, "First Player"), pick(30, bears), { ...pick(62, ravens), player: null }];
const evaluations = [{ team: ravens, grade: "A-", selections: [{ pick: { id: 29 }, grade: "B+" }, { pick: { id: 61 }, grade: "Limited" }] }];
const one = buildDraftClasses({ picks, controlledTeams: [{ team: ravens }], evaluations });
const two = buildDraftClasses({ picks, controlledTeams: [{ team: ravens }, { team: bears }], evaluations });

check("a class is the team's own picks in draft order", () => { assert.deepEqual(one[0].picks.map((item) => item.number), [29, 61]); assert.equal(one[0].picks[0].name, "First Player"); });
check("only letter grades already shown are used", () => {
  assert.deepEqual([one[0].grade, ...one[0].picks.map((item) => item.grade)], ["A-", "B+", null]); assert.equal(two[1].grade, null);
  for (const grade of [null, undefined, "", "—", "Pending", 91]) assert.equal(buildDraftClasses({ picks, controlledTeams: [{ team: ravens }], evaluations: [{ team: ravens, grade }] })[0].grade, null);
});
check("message lists every pick and the grade", () => assert.equal(composeDraftMessage(buildDraftShareText({ classes: one })), "I ran the 2027 draft for the Ravens on LBHT and got an A-.\n\nR1 #29 First Player, EDGE, Miami\nR2 #61 Player Number61, EDGE, Miami\n\nSee every pick:"));
check("a missing grade is left out", () => assert.match(composeDraftMessage(buildDraftShareText({ classes: [{ ...one[0], grade: null }] })), /^I ran the 2027 draft for the Ravens on LBHT\.\n/));
check("several teams each get a list and grade", () => assert.match(composeDraftMessage(buildDraftShareText({ classes: two })), /\n\nRavens \(A-\)\nR1 #29 .*\nR2 #61 .*\nBears\nR1 #30 /));
check("someone else's draft is not claimed", () => { const message = composeDraftMessage(buildDraftShareText({ classes: one, shared: true })); assert.doesNotMatch(message, /\bI\b|\bMy\b/); assert.match(message, /Grade: A-/); });
check("no picks still gives a message", () => assert.equal(composeDraftMessage(buildDraftShareText({ classes: [] })), "I ran a 2027 NFL mock draft on LBHT. See every pick:"));

const linksFor = (classes) => Object.fromEntries(buildDraftShareLinks({ url, text: buildDraftShareText({ classes }) }).map((item) => [item.id, new URL(item.href)]));
const classOf = (count, name) => buildDraftClasses({ picks: Array.from({ length: count }, (_, i) => pick(i + 1, ravens, name)), controlledTeams: [{ team: ravens }], evaluations });
check("every site is offered over https, email by mailto", () => { const links = linksFor(one); assert.deepEqual(Object.keys(links), ["x", "facebook", "threads", "bluesky", "reddit", "whatsapp", "email"]); for (const [id, link] of Object.entries(links)) assert.equal(link.protocol, id === "email" ? "mailto:" : "https:"); });
check("posts fit each site and always keep the link", () => {
  for (const classes of [one, two, classOf(7), classOf(12, "Bartholomew Featherstonehaugh-Smith Jr."), classOf(257), []]) {
    const links = linksFor(classes);
    assert.ok(links.x.searchParams.get("text").length + 24 <= 280); assert.equal(links.x.searchParams.get("url"), url);
    assert.ok(links.threads.searchParams.get("text").length + url.length + 1 <= 500); assert.equal(links.threads.searchParams.get("url"), url);
    assert.ok(links.bluesky.searchParams.get("text").length <= 300);
    assert.equal(links.facebook.searchParams.get("u"), url);
    for (const id of ["bluesky", "reddit", "whatsapp"]) assert.ok(links[id].searchParams.get("text").endsWith(` ${url}`));
    assert.ok(links.email.href.length < 2040); assert.ok(links.email.searchParams.get("body").endsWith(`\r\n\r\n${url}`));
  }
});
check("email and WhatsApp carry a full seven-round class", () => { const links = linksFor(classOf(10)); for (const text of [links.email.searchParams.get("body"), links.whatsapp.searchParams.get("text")]) { assert.equal(text.match(/#\d+ /g).length, 10); assert.doesNotMatch(text, /more/); } });
check("a shortened list says how many are missing", () => { const text = linksFor(classOf(12)).x.searchParams.get("text"); assert.equal(text.match(/#\d+ /g).length + Number(text.match(/\+(\d+) more/)[1]), 12); });
check("X carries a typical seven-round class in full", () => { const text = linksFor(classOf(7, "Solomon Lightfoot")).x.searchParams.get("text"); assert.equal(text.match(/#\d+ /g).length, 7); assert.doesNotMatch(text, /more/); });
check("special characters survive", () => assert.match(linksFor(classOf(1, "D'Andre & Co. 50% #1")).x.searchParams.get("text"), /D'Andre & Co\. 50% #1/));
check("the picture lists every pick up to its limit", () => { assert.equal(draftShareImageRows(one).length, 2); assert.equal(draftShareImageRows(two).filter((row) => row.kind === "team").length, 2); const rows = draftShareImageRows(classOf(257)); assert.equal(rows.length, 41); assert.equal(rows.at(-1).count, 217); });
console.log(`${passed}/${passed} draft sharing checks passed`);
