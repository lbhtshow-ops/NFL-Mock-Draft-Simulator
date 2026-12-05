const PUBLIC_PATHS = new Set([
  "/health",
  "/teams/",
  "/players/by_year/",
  "/draft_picks/",
  "/promotions/active",
  // BETA-13 amendment A: current projected draft order (read-only, no credentials).
  "/draft-order/current",
  // BETA-13 Package C: public news feed with verified prospect links (read-only, no credentials).
  "/live-wire",
]);

const PUBLIC_PATH_PATTERNS = [
  /^\/prospects\/[^/]+\/contributor-reports$/,
];

const PRODUCTION_ORIGIN =
  "https://lbht-mds-api.onrender.com";

export function createLBHTPublicApiClient({
  axios,
  baseURL,
  development = false,
} = {}) {
  if (typeof axios?.create !== "function") {
    throw new Error("Axios factory required");
  }

  if (
    !(
      (development === true && baseURL === "/api") ||
      baseURL === PRODUCTION_ORIGIN
    )
  ) {
    throw new Error("Untrusted public API origin");
  }

  const transport = axios.create({
    baseURL,
    timeout: 30000,
    maxRedirects: 0,
    allowAbsoluteUrls: false,
  });

  function validate(path, options = {}) {
    if (
      !PUBLIC_PATHS.has(path) &&
      !PUBLIC_PATH_PATTERNS.some(pattern => pattern.test(path))
    ) {
      throw new Error("Public API route prohibited");
    }

    if (
      options === null ||
      typeof options !== "object" ||
      Array.isArray(options)
    ) {
      throw new Error("Invalid public API options");
    }

    const allowed = new Set([
      "params", "signal", "timeout", "headers",
    ]);

    for (const key of Object.keys(options)) {
      if (!allowed.has(key)) {
        throw new Error("Public API option prohibited");
      }
    }

    const config = {};

    if (options.params !== undefined) {
      const params = options.params;

      if (
        !params ||
        Object.getPrototypeOf(params) !== Object.prototype ||
        Object.keys(params).some(
          key => !["year", "limit", "skip"].includes(key)
        )
      ) {
        throw new Error("Public API parameters prohibited");
      }

      for (const [key, value] of Object.entries(params)) {
        if (!Number.isSafeInteger(value) || value < 0) {
          throw new Error(`Invalid public API parameter: ${key}`);
        }
      }

      config.params = { ...params };
    }

    if (options.timeout !== undefined) {
      if (
        !Number.isSafeInteger(options.timeout) ||
        options.timeout < 1 ||
        options.timeout > 60000
      ) {
        throw new Error("Invalid public API timeout");
      }

      config.timeout = options.timeout;
    }

    if (options.signal !== undefined) {
      if (
        !options.signal ||
        typeof options.signal.addEventListener !== "function" ||
        typeof options.signal.aborted !== "boolean"
      ) {
        throw new Error("Invalid cancellation signal");
      }

      config.signal = options.signal;
    }

    if (options.headers !== undefined) {
      const headers = options.headers;

      if (
        !headers ||
        Object.getPrototypeOf(headers) !== Object.prototype ||
        Object.entries(headers).some(
          ([key, value]) =>
            !["cache-control", "pragma"].includes(
              key.toLowerCase()
            ) ||
            !["no-cache", "no-store"].includes(value)
        )
      ) {
        throw new Error("Public API headers prohibited");
      }

      config.headers = { ...headers };
    }

    return config;
  }

  return Object.freeze({
    get(path, options) {
      return transport.get(path, validate(path, options));
    },
    post() {
      throw new Error("Public mutations prohibited");
    },
    put() {
      throw new Error("Public mutations prohibited");
    },
    delete() {
      throw new Error("Public mutations prohibited");
    },
  });
}
