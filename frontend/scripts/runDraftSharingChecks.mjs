// Share Draft: one line and the link for every site, and the rows of the results picture.
import assert from "node:assert/strict";
import { buildDraftClasses, buildDraftShareLinks, buildDraftShareText } from "../src/utils/draftSharing.js";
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
const text = (classes, shared) => buildDraftShareText({ classes, shared });
check("the post is one line with the grade", () => { assert.equal(text(one).lead, "I ran the 2027 draft for the Ravens on LBHT and got an A-."); assert.equal(text(one).subject, "My 2027 NFL mock draft: Ravens (A-)"); });
check("a missing grade is left out", () => { const plain = text([{ ...one[0], grade: null }]); assert.equal(plain.lead, "I ran the 2027 draft for the Ravens on LBHT."); assert.equal(plain.subject, "My 2027 NFL mock draft: Ravens"); });
check("several teams, or none, still give a line", () => { for (const classes of [two, []]) assert.equal(text(classes).lead, "I ran a 2027 NFL mock draft on LBHT."); });
check("someone else's draft is not claimed", () => { const other = text(one, true); assert.doesNotMatch(`${other.lead} ${other.subject}`, /\bI\b|\bMy\b/); assert.match(other.lead, /Grade: A-/); });

const linksFor = (classes) => Object.fromEntries(buildDraftShareLinks({ url, text: text(classes) }).map((item) => [item.id, new URL(item.href)]));
const classOf = (count, name) => buildDraftClasses({ picks: Array.from({ length: count }, (_, i) => pick(i + 1, ravens, name)), controlledTeams: [{ team: ravens }], evaluations });
check("every site is offered over https, email by mailto", () => { const links = linksFor(one); assert.deepEqual(Object.keys(links), ["x", "facebook", "threads", "bluesky", "reddit", "whatsapp", "email"]); for (const [id, link] of Object.entries(links)) assert.equal(link.protocol, id === "email" ? "mailto:" : "https:"); });
check("every post keeps the link, which brings the picture", () => { for (const link of Object.values(linksFor(one))) assert.ok([...link.searchParams.values()].some((value) => value.endsWith(url))); });
check("no post names a prospect", () => { for (const link of Object.values(linksFor(classOf(7, "Zebulon Quill")))) assert.doesNotMatch(decodeURIComponent(link.href), /Zebulon|EDGE|Miami/); });
check("Reddit gets a link post with a title", () => { const { reddit } = linksFor(one); assert.equal(reddit.searchParams.get("type"), "LINK"); assert.equal(reddit.searchParams.get("title"), "My 2027 NFL mock draft: Ravens (A-)"); });
check("the picture lists every pick up to its limit", () => { assert.equal(draftShareImageRows(one).length, 2); assert.equal(draftShareImageRows(two).filter((row) => row.kind === "team").length, 2); const rows = draftShareImageRows(classOf(257)); assert.equal(rows.length, 41); assert.equal(rows.at(-1).count, 217); });
console.log(`${passed}/${passed} draft sharing checks passed`);
