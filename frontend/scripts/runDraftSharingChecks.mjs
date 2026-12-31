// Share Draft: message text and the link for every site.
import assert from "node:assert/strict";
import { buildDraftShareLinks, buildDraftShareText } from "../src/utils/draftSharing.js";

let passed = 0;
const check = (name, run) => { run(); passed += 1; console.log(`PASS ${name}`); };
const url = "https://draft.lbhtshow.com/shared-results/abc_DEF-123";

check("one team with a grade", () => assert.deepEqual(buildDraftShareText({ year: 2027, teamNames: ["Ravens"], grade: "A-" }), { subject: "My 2027 NFL mock draft: Ravens", message: "I ran the 2027 draft for the Ravens on LBHT and got an A-. See every pick:" }));
check("a B grade reads correctly", () => assert.match(buildDraftShareText({ teamNames: ["49ers"], grade: "B+" }).message, /and got a B\+\. See/));
check("no grade is invented", () => { for (const grade of [null, undefined, "", "—", "Pending"]) assert.equal(buildDraftShareText({ teamNames: ["Ravens"], grade }).message, "I ran the 2027 draft for the Ravens on LBHT. See every pick:"); });
check("several teams or none", () => { for (const teamNames of [[], ["Ravens", "Bears"]]) assert.equal(buildDraftShareText({ teamNames, grade: "A" }).message, "I ran a 2027 NFL mock draft on LBHT. See every pick:"); });
check("someone else's draft is not claimed", () => assert.doesNotMatch(Object.values(buildDraftShareText({ teamNames: ["Ravens"], grade: "A", shared: true })).join(" "), /\bI\b|\bMy\b/));

const text = { subject: "My 2027 NFL mock draft: Ravens", message: "50% & more + #1? See every pick:" };
const links = Object.fromEntries(buildDraftShareLinks({ url, ...text }).map((item) => [item.id, new URL(item.href)]));
check("every site is offered over https, email by mailto", () => { assert.deepEqual(Object.keys(links), ["x", "facebook", "threads", "bluesky", "reddit", "whatsapp", "email"]); for (const [id, link] of Object.entries(links)) assert.equal(link.protocol, id === "email" ? "mailto:" : "https:"); });
check("message and link survive encoding", () => {
  for (const id of ["x", "threads"]) { assert.equal(links[id].searchParams.get("text"), text.message); assert.equal(links[id].searchParams.get("url"), url); }
  assert.equal(links.facebook.searchParams.get("u"), url);
  assert.equal(links.reddit.searchParams.get("url"), url); assert.equal(links.reddit.searchParams.get("title"), text.subject);
  for (const id of ["bluesky", "whatsapp"]) assert.equal(links[id].searchParams.get("text"), `${text.message} ${url}`);
  assert.ok(!links.email.href.includes("+")); assert.equal(links.email.searchParams.get("subject"), text.subject); assert.equal(links.email.searchParams.get("body"), `${text.message}\n\n${url}`);
});
console.log(`${passed}/${passed} draft sharing checks passed`);
