import assert from "node:assert/strict";
import { createLBHTApiRouter } from "../src/auth/LBHTApiRouter.js";
import { listApplicationInventoryProspects } from "../src/data/footballIntelligence/prospectCatalog/ApplicationProspectInventory.js";
import { P27B2_IDENTITY_AUTHORIZATIONS } from "../src/data/footballIntelligence/prospectCatalog/P27B2PendingIdentityDraftBoundary.js";

const calls = [];
const client = (category) => ({
  get(path, options) {
    calls.push({ category, path, options });
    return Promise.resolve({ data: [] });
  },
  post() { return Promise.resolve({ data: {} }); },
  put() { return Promise.resolve({ data: {} }); },
  delete() { return Promise.resolve({ data: {} }); },
});

const router = createLBHTApiRouter({
  draftApi: client("draft"),
  publicApi: client("public"),
});

// This is the exact synchronous call that crashed the production Scouting tab
// before any request was sent. It must route to the credential-free client.
await router.get("/live-wire");

const prospects = listApplicationInventoryProspects({ draftYear: 2027 });
// The frontend inventory deliberately retains 446 physical rows: the 445
// governed runtime identities plus the preserved non-governed legacy record.
assert.equal(prospects.length, 446, "Physical prospect inventory changed.");

for (const prospect of prospects) {
  const encodedRef = encodeURIComponent(prospect.applicationProspectRef);
  await router.get(`/prospects/${encodedRef}/contributor-reports`, {
    signal: new AbortController().signal,
  });
}

const requiredNames = [
  "Jackson Harris",
  "Audavion Collins",
  "Fred Johnson",
  "Evan Johnson",
];
for (const name of requiredNames) {
  assert.ok(
    prospects.some((prospect) => prospect.identity.displayName === name),
    `${name} is missing from the V25 runtime inventory.`,
  );
}

const authorizedIdentities = Object.values(P27B2_IDENTITY_AUTHORIZATIONS);
assert.equal(authorizedIdentities.length, 5);
for (const identity of authorizedIdentities) {
  assert.ok(
    prospects.some((prospect) => prospect.applicationProspectRef === identity.applicationProspectRef),
    `${identity.displayName} is missing from the runtime inventory.`,
  );
}

assert.equal(calls.length, 447);
assert.equal(calls[0].category, "public");
assert.equal(calls[0].path, "/live-wire");
assert.ok(calls.slice(1).every((call) => call.category === "public"));

assert.throws(
  () => router.get("/live-wire/private"),
  /API route not approved/,
  "The hotfix must not broaden the public API boundary.",
);

console.log(JSON.stringify({
  suite: "LBHT MDS V25.1 Scouting Hotfix Regression",
  status: "PASS",
  governedRuntimeProspectsCovered: 445,
  physicalInventoryRowsCovered: prospects.length,
  scoutingRouteExecutions: calls.length,
  newProspectsVerified: requiredNames,
  newlyAuthorizedIdentitiesVerified: authorizedIdentities.map((identity) => identity.displayName),
  liveWireRoutedPublicly: true,
  adjacentRouteRejected: true,
}, null, 2));
