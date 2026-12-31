// One-tap sign-in from LBHT Members: checks the address clean-up, the code trade and the fallback.
import assert from "node:assert/strict";
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { consumeLBHTHandoff, hasLBHTHandoff, needsClassicSignIn } from "../src/auth/lbhtHandoff.js";

let passed = 0;
const check = async (name, run) => { await run(); passed += 1; console.log(`PASS ${name}`); };

const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const inline = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const boot = (hash) => {
  const window = {}, replaced = [];
  new Function("window", "location", "history", inline)(window, { hash, pathname: "/", search: "?a=1" }, { replaceState: (...args) => replaced.push(args[2]) });
  return { window, replaced };
};

await check("clean-up runs before the app script", () => assert.ok(html.indexOf("<script>") < html.indexOf("src/main.jsx")));
await check("code is taken out of the address", () => {
  const { window, replaced } = boot("#lbht_handoff=ab%2Bc");
  assert.equal(window.__lbhtHandoff, "ab+c"); assert.deepEqual(replaced, ["/?a=1"]); assert.equal(needsClassicSignIn(window), false);
});
await check("classic marker asks for the simulator's own form", () => {
  const { window, replaced } = boot("#lbht_signin=classic");
  assert.equal(needsClassicSignIn(window), true); assert.equal(hasLBHTHandoff(window), false); assert.equal(replaced.length, 1);
});
await check("a broken code falls back to the form", () => {
  const { window, replaced } = boot("#lbht_handoff=%E0%A4%A");
  assert.equal(needsClassicSignIn(window), true); assert.equal(replaced.length, 1);
});
await check("ordinary addresses are left alone", () => {
  for (const hash of ["", "#lbht-member-access", "#draft-setup"]) { const { window, replaced } = boot(hash); assert.deepEqual([window, replaced], [{}, []]); }
});

// Real supabase-js client against a stand-in server.
const requests = [];
let reply;
const memory = new Map();
const client = createClient("https://aaaaaaaaaaaaaaaaaaaa.supabase.co", "local-test-key", {
  auth: { autoRefreshToken: false, detectSessionInUrl: false, storage: { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: (k) => memory.delete(k) } },
  global: { fetch: async (url, init) => { requests.push({ url: String(url), body: init.body ? JSON.parse(init.body) : null }); return reply(); } },
});
const auth = { async signInWithHandoff(code) { const { data, error } = await client.auth.verifyOtp({ token_hash: code, type: "email" }); if (error) throw error; return data.session; } };
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const session = (id) => json(200, { access_token: `token-${id}`, refresh_token: `refresh-${id}`, token_type: "bearer", expires_in: 3600, user: { id, email: `${id}@example.com` } });

await check("a good code signs the member in, once", async () => {
  reply = () => session("fan-one");
  const window = { __lbhtHandoff: "one-time" };
  assert.equal(await consumeLBHTHandoff(auth, { target: window }), true);
  assert.match(requests[0].url, /\/auth\/v1\/verify$/);
  assert.equal(requests[0].body.token_hash, "one-time"); assert.equal(requests[0].body.type, "email");
  assert.equal((await client.auth.getSession()).data.session.user.id, "fan-one");
  assert.equal(await consumeLBHTHandoff(auth, { target: window }), false);
  assert.equal(requests.length, 1); assert.equal(needsClassicSignIn(window), false);
});
await check("a used code shows the form and keeps the current sign-in", async () => {
  reply = () => json(403, { error_code: "otp_expired", msg: "Email link is invalid or has expired" });
  const window = { __lbhtHandoff: "used" };
  assert.equal(await consumeLBHTHandoff(auth, { target: window }), false);
  assert.equal(needsClassicSignIn(window), true);
  assert.equal((await client.auth.getSession()).data.session.user.id, "fan-one");
});
await check("a different member replaces the previous one", async () => {
  reply = () => session("fan-two");
  assert.equal(await consumeLBHTHandoff(auth, { target: { __lbhtHandoff: "next" } }), true);
  assert.equal((await client.auth.getSession()).data.session.user.id, "fan-two");
});
await check("a server that never answers does not hold the page", async () => {
  const window = { __lbhtHandoff: "slow" }, started = Date.now();
  assert.equal(await consumeLBHTHandoff({ signInWithHandoff: () => new Promise(() => {}) }, { target: window, timeoutMs: 40 }), false);
  assert.ok(Date.now() - started < 1000); assert.equal(needsClassicSignIn(window), true);
});
await check("no code means no request", async () => {
  const before = requests.length;
  assert.equal(await consumeLBHTHandoff(auth, { target: {} }), false); assert.equal(requests.length, before);
});
console.log(`${passed}/${passed} hand-off checks passed`);
