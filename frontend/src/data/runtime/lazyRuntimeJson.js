// On-demand loader for large runtime JSON projections.
//
// Static JSON imports are bundled into the eagerly loaded Draft Room chunk. For
// projections the Draft Room does not read during normal play, this loader keeps
// them out of that chunk:
//   - Node (diagnostics/scripts): read synchronously from disk at module init, so
//     script behavior is unchanged.
//   - Browser: fetched as a separate chunk on first access. Until it arrives,
//     `get()` returns `empty` (the same shape with no records). Await `load()` when
//     the data must be present.
export function createLazyRuntimeJson({ load, relativePath, baseUrl, empty }) {
  let data = null;
  let pending = null;

  const nodeProcess = typeof window === "undefined" ? globalThis.process : null;
  if (nodeProcess?.getBuiltinModule) {
    const fs = nodeProcess.getBuiltinModule("fs");
    const { fileURLToPath } = nodeProcess.getBuiltinModule("url");
    const location = new URL(relativePath, baseUrl);
    data = JSON.parse(fs.readFileSync(fileURLToPath(location), "utf8"));
  }

  function ensureLoaded() {
    if (data) return Promise.resolve(data);
    if (!pending) {
      pending = load()
        .then((module) => {
          data = module?.default ?? module;
          return data;
        })
        .catch((error) => {
          pending = null;
          console.warn(`Runtime data ${relativePath} could not be loaded`, error);
          return empty;
        });
    }
    return pending;
  }

  return {
    get() {
      if (!data) ensureLoaded();
      return data || empty;
    },
    load: ensureLoaded,
  };
}

export default createLazyRuntimeJson;
