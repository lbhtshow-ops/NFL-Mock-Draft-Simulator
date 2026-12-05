import assert from "node:assert/strict";
import { createLBHTApiRouter } from "../src/auth/LBHTApiRouter.js";
import { createLBHTPublicApiClient } from "../src/auth/LBHTPublicApiClient.js";

const calls = [];
const client = (category) => ({
  get(path, options) {
    calls.push({ category, method: "get", path, options });
    return Promise.resolve({ data: [] });
  },
  post(path, data, options) {
    calls.push({ category, method: "post", path, data, options });
    return Promise.resolve({ data: {} });
  },
  put(path, data, options) {
    calls.push({ category, method: "put", path, data, options });
    return Promise.resolve({ data: {} });
  },
  delete(path, options) {
    calls.push({ category, method: "delete", path, options });
    return Promise.resolve({ data: {} });
  },
});

const router = createLBHTApiRouter({
  draftApi: client("draft"),
  publicApi: client("public"),
});

const encodedRef = encodeURIComponent("app-prospect:2027:jadan-baugh");
const path = `/prospects/${encodedRef}/contributor-reports`;
const signal = new AbortController().signal;
const response = await router.get(path, { signal });
const liveWireResponse = await router.get("/live-wire");

assert.deepEqual(response.data, []);
assert.deepEqual(liveWireResponse.data, []);
assert.deepEqual(calls, [
  { category: "public", method: "get", path, options: { signal } },
  { category: "public", method: "get", path: "/live-wire", options: undefined },
]);
assert.throws(() => router.post(path, {}), /Public reference mutations prohibited/);
assert.throws(() => router.get(`/prospects/${encodedRef}/private-reports`), /API route not approved/);
assert.throws(() => router.get("/prospects/a/b/contributor-reports"), /API route not approved/);

const transportCalls = [];
const publicClient = createLBHTPublicApiClient({
  axios: {
    create(config) {
      assert.equal(config.baseURL, "/api");
      return {
        get(requestPath, options) {
          transportCalls.push({ requestPath, options });
          return Promise.resolve({ data: [] });
        },
      };
    },
  },
  baseURL: "/api",
  development: true,
});
await publicClient.get(path, { signal });
await publicClient.get("/live-wire");
assert.equal(transportCalls[0].requestPath, path);
assert.equal(transportCalls[0].options.signal, signal);
assert.equal(transportCalls[1].requestPath, "/live-wire");
assert.throws(() => publicClient.get(`/prospects/${encodedRef}/private-reports`), /Public API route prohibited/);
assert.throws(() => publicClient.get("/prospects/a/b/contributor-reports"), /Public API route prohibited/);

console.log(JSON.stringify({
  suite: "BETA-06DE Prospect Intelligence Render Regression",
  status: "PASS",
  checks: {
    contributorReportsGetUsesPublicClient: true,
    encodedCanonicalProspectRefAccepted: true,
    abortSignalPreserved: true,
    contributorReportMutationRejected: true,
    adjacentPrivateRouteRejected: true,
    nestedPathInjectionRejected: true,
    publicTransportAllowlistAligned: true,
    scoutingNewsRouteUsesPublicClient: true,
  },
}, null, 2));
