const DRAFT_ROUTES = [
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
  // Maintenance RC: logo and analyst photo uploads, administrator member search.
  /^\/admin\/scouting\/organizations\/[0-9]+\/logo$/,
  /^\/admin\/scouting\/contributors\/[0-9]+\/avatar$/,
  /^\/admin\/scouting\/members\/search$/,
  /^\/me\/scouting-roles$/,
  /^\/admin\/scouting\/reports\/[0-9]+(?:\/(?:publish|unpublish|archive|reject|evidence))?$/,
  /^\/admin\/scouting\/evidence\/[0-9]+\/(?:qualify|withdraw)$/,
  /^\/contributor\/scouting\/(?:me|prospects)$/,
  /^\/contributor\/scouting\/reports(?:\/[0-9]+(?:\/(?:submit|retract|withdraw|revisions))?)?$/,
];

const PUBLIC_ROUTES = [
  /^\/health$/,
  /^\/teams\/$/,
  /^\/players\/by_year\/$/,
  /^\/draft_picks\/$/,
  /^\/promotions\/active$/,
  /^\/prospects\/[^/]+\/contributor-reports$/,
  /^\/draft-order\/current$/,
  // BETA-13 Package C: ProspectNews mounts only on the shared Scouting tab.
  // Keep this aligned with LBHTPublicApiClient so the router does not throw
  // synchronously before the component can handle a network failure.
  /^\/live-wire$/,
];

function routeCategory(path) {
  if (typeof path !== "string") {
    throw new Error("API path required");
  }

  if (DRAFT_ROUTES.some(pattern => pattern.test(path))) {
    return "draft";
  }

  if (PUBLIC_ROUTES.some(pattern => pattern.test(path))) {
    return "public";
  }

  throw new Error("API route not approved");
}

export function createLBHTApiRouter({
  draftApi,
  publicApi,
} = {}) {
  for (const method of ["get", "post", "put", "delete"]) {
    if (
      typeof draftApi?.[method] !== "function" ||
      typeof publicApi?.[method] !== "function"
    ) {
      throw new Error("Both API clients are required");
    }
  }

  function dispatch(method, path, payload, options) {
    const category = routeCategory(path);

    if (category === "public" && method !== "get") {
      throw new Error("Public reference mutations prohibited");
    }

    const target = category === "draft" ? draftApi : publicApi;

    if (method === "get" || method === "delete") {
      return target[method](path, options);
    }

    return target[method](path, payload, options);
  }

  return Object.freeze({
    get(path, options) {
      return dispatch("get", path, undefined, options);
    },

    post(path, data, options) {
      return dispatch("post", path, data, options);
    },

    put(path, data, options) {
      return dispatch("put", path, data, options);
    },

    delete(path, options) {
      return dispatch("delete", path, undefined, options);
    },
  });
}
