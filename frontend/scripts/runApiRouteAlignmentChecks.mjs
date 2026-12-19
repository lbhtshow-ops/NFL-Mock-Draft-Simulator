// Every path the router sends to the authenticated client must also pass that client's own check;
// otherwise the call fails in the browser with "Authenticated API path prohibited" before any request
// is made (the logo and analyst photo uploads did, 2026-12-19). Also checks the upload error wording.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const listIn = (source, name) => {
  const start = source.indexOf(`const ${name} = [`);
  if (start < 0) throw new Error(`${name} not found`);
  const body = source.slice(start, source.indexOf("];", start));
  return [...body.matchAll(/^\s*(\/\^.*\$\/),\s*$/gm)].map((match) => match[1]);
};

let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${extra ? `: ${extra}` : ""}`);
  if (!ok) failures += 1;
};

const routed = listIn(read("src/auth/LBHTApiRouter.js"), "DRAFT_ROUTES");
const allowed = listIn(read("src/auth/LBHTDraftApiClient.js"), "ROUTES");
check("router draft routes found", routed.length >= 15, `${routed.length}`);
const missing = routed.filter((pattern) => !allowed.includes(pattern));
check("every routed path is allowed by the authenticated client", missing.length === 0, missing.join(" "));
const extra = allowed.filter((pattern) => !routed.includes(pattern));
check("the client allows nothing the router does not send it", extra.length === 0, extra.join(" "));

// Concrete calls the Scouting Administration page makes.
const { createLBHTDraftApiClient } = await import("../src/auth/LBHTDraftApiClient.js");
const client = createLBHTDraftApiClient({
  baseURL: "https://lbht-mds-api.onrender.com",
  trustedOrigin: "https://lbht-mds-api.onrender.com",
  sessionAdapter: { getAccessToken: async () => { throw new Error("no session in checks"); } },
});
for (const [label, call] of [
  ["organization logo upload", () => client.put("/admin/scouting/organizations/3/logo", { data_base64: "x" })],
  ["analyst photo removal", () => client.delete("/admin/scouting/contributors/7/avatar")],
  ["member search", () => client.get("/admin/scouting/members/search")],
]) {
  let message = "";
  try { await call(); } catch (problem) { message = problem.message; }
  check(`${label} passes the path check`, message !== "Authenticated API path prohibited", message);
}

const field = read("src/components/scouting/ScoutingImageField.jsx");
const start = field.indexOf("export function describeImageProblem");
const end = field.slice(start).search(/\r?\n\}\r?\n/);
const body = field.slice(start, start + end).replace("export function", "function") + "\n}";
const describeImageProblem = new Function(`${body}; return describeImageProblem;`)();
const cases = [
  [{ response: { status: 422, data: { detail: "Images must be 5 MB or smaller" } } }, "save", /^Images must be 5 MB or smaller\. Nothing was saved\.$/],
  [{ response: { status: 401 } }, "save", /sign-in has expired/],
  [{ response: { status: 403, data: { detail: "Administrator access required" } } }, "save", /isn't allowed/],
  [{ response: { status: 502 } }, "save", /error 502/],
  [{ request: {}, code: "ERR_NETWORK" }, "remove", /couldn't be reached.*not removed/],
  [new Error("Authenticated API path prohibited"), "save", /problem on our side, not with your image/],
];
for (const [problem, action, expected] of cases) {
  const text = describeImageProblem(problem, action);
  check(`upload error: ${expected}`, expected.test(text), text);
}
check("no raw internal message reaches the page", !/problem\.message/.test(body));

console.log(failures ? `${failures} FAILED` : "ALL PASS");
process.exit(failures ? 1 : 0);
