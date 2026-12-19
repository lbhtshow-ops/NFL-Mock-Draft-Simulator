import axios from "axios";

// BETA-13 K: a stalled session read/refresh must not hold a request open past the HTTP timeout.
export const ACCESS_TOKEN_TIMEOUT_MS = 15000;

const PRODUCTION_ORIGIN =
  "https://lbht-mds-api.onrender.com";

const ROUTES = [
  /^\/beta\/access$/,
  /^\/mock_drafts\/bootstrap$/,
  /^\/mock_drafts(?:\/[0-9]+)?$/,
  /^\/mock_drafts\/[0-9]+\/(?:trades|draft-capital|transactions|restart|result-share|evaluation-snapshot|evaluation-request)$/,
  /^\/mock_draft_picks(?:\/[0-9]+)?$/,
  /^\/user_controlled_teams(?:\/[0-9]+)?$/,
  // BETA-13: per-prospect FIE statistical facts (members only; server-side extraction guard).
  /^\/prospect-intelligence\/facts\/app-prospect:[0-9]{4}:[a-z0-9-]+(?::[a-z0-9-]+)?$/,
  /^\/admin\/promotions(?:\/[0-9]+(?:\/(?:publish|unpublish|remove))?)?$/,
  // Scouting administration (P34) and designated contributors (BETA-06F-E). Authorization is
  // enforced server-side; these patterns only route the calls to the authenticated client.
  /^\/admin\/scouting\/(?:organizations|contributors|reports)$/,
  /^\/admin\/scouting\/contributors\/[0-9]+\/account$/,
  /^\/admin\/scouting\/contributors\/designations$/,
  // Logo and analyst photo uploads, administrator member search. Keep aligned with DRAFT_ROUTES in
  // LBHTApiRouter.js: a path the router sends here but this list lacks fails before any request is made.
  /^\/admin\/scouting\/organizations\/[0-9]+\/logo$/,
  /^\/admin\/scouting\/contributors\/[0-9]+\/avatar$/,
  /^\/admin\/scouting\/members\/search$/,
  /^\/me\/scouting-roles$/,
  /^\/admin\/scouting\/reports\/[0-9]+(?:\/(?:publish|unpublish|archive|reject|evidence))?$/,
  /^\/admin\/scouting\/evidence\/[0-9]+\/(?:qualify|withdraw)$/,
  /^\/contributor\/scouting\/(?:me|prospects)$/,
  /^\/contributor\/scouting\/reports(?:\/[0-9]+(?:\/(?:submit|retract|withdraw|revisions))?)?$/,
];

function validatePath(path) {
  if (
    typeof path !== "string" ||
    !ROUTES.some(pattern => pattern.test(path))
  ) {
    throw new Error("Authenticated API path prohibited");
  }
}

function validateOptions(options) {
  if (options === undefined) return {};

  if (
    options === null ||
    typeof options !== "object" ||
    Array.isArray(options) ||
    Object.keys(options).some(key => key !== "signal")
  ) {
    throw new Error("Authenticated request options prohibited");
  }

  if (
    options.signal !== undefined &&
    (
      typeof options.signal !== "object" ||
      typeof options.signal.addEventListener !== "function" ||
      typeof options.signal.aborted !== "boolean"
    )
  ) {
    throw new Error("Invalid cancellation signal");
  }

  return options.signal === undefined
    ? {}
    : { signal: options.signal };
}

export function createLBHTDraftApiClient({
  baseURL,
  trustedOrigin,
  development = false,
  sessionAdapter,
  tokenTimeoutMs = ACCESS_TOKEN_TIMEOUT_MS,
} = {}) {
  if (typeof sessionAdapter?.getAccessToken !== "function") {
    throw new Error("LBHT session adapter required");
  }

  const local = development === true && baseURL === "/api";

  if (!local) {
    if (
      baseURL !== PRODUCTION_ORIGIN ||
      trustedOrigin !== PRODUCTION_ORIGIN
    ) {
      throw new Error("Untrusted MDS API configuration");
    }
  }

  const internal = axios.create({
    baseURL,
    timeout: 30000,
    maxRedirects: 0,
    allowAbsoluteUrls: false,
  });

  internal.interceptors.request.use(async config => {
    // BETA-13 K: the axios timeout starts only after this interceptor, so a stalled session read or
    // refresh used to hang a request (and a user's Draft selection) indefinitely. Bound it.
    let tokenTimer;
    const token = await Promise.race([
      sessionAdapter.getAccessToken(),
      new Promise((_, reject) => { tokenTimer = setTimeout(() => reject(new Error("LBHT session token unavailable (timeout)")), tokenTimeoutMs); }),
    ]).finally(() => clearTimeout(tokenTimer));

    if (typeof token !== "string" || !token.trim()) {
      throw new Error("LBHT authentication required");
    }

    config.headers.set("Authorization", `Bearer ${token}`);
    config.maxRedirects = 0;
    config.allowAbsoluteUrls = false;
    return config;
  });

  function request(method, path, data, options) {
    validatePath(path);
    const safeOptions = validateOptions(options);

    return internal.request({
      ...safeOptions,
      method,
      url: path,
      ...(method === "GET" || method === "DELETE"
        ? {}
        : { data }),
    });
  }

  return Object.freeze({
    get(path, options) {
      return request("GET", path, undefined, options);
    },
    post(path, data, options) {
      return request("POST", path, data, options);
    },
    put(path, data, options) {
      return request("PUT", path, data, options);
    },
    delete(path, options) {
      return request("DELETE", path, undefined, options);
    },
  });
}
