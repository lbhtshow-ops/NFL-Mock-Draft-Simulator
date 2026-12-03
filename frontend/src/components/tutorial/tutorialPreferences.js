// BETA-07E: browser-local tutorial preferences for the private beta.
//
// - Each tutorial has a versioned identifier and is tracked independently.
// - Preferences are scoped to the signed-in LBHT account when one is available.
//   The scope key is a one-way hash of the account id; no token, email or other
//   account detail is stored.
// - Unavailable or corrupted storage never throws: the tutorial simply behaves as
//   "not yet seen" for this page view.
// - No server writes, migrations or profile changes. Cross-device sync is deferred.

export const TUTORIAL_IDS = Object.freeze({
  GETTING_STARTED: "getting-started.v1",
  DRAFT_ROOM: "draft-room.v1",
  DRAFT_RESULTS: "draft-results.v1",
  TRADE_OFFER_TIP: "trade-offer-tip.v1",
  // BETA-10: scouting workspaces (signed-in role holders only).
  // BETA-11: v2 tours cover the full workflow, so members who saw v1 are offered them once.
  CONTRIBUTOR_STUDIO: "contributor-studio.v2",
  SCOUTING_ADMIN: "scouting-admin.v2",
});

export const TUTORIAL_STATUSES = Object.freeze(["completed", "skipped"]);
const KNOWN_IDS = new Set(Object.values(TUTORIAL_IDS));
const STORAGE_PREFIX = "lbht:tutorials:v1:";
export const GUEST_SCOPE = "guest";

function safeStorage(storage) {
  if (storage) return storage;
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

// FNV-1a (32-bit, twice with different seeds) — a stable, non-reversible key.
function hashText(text, seed) {
  let hash = seed >>> 0;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function tutorialScopeForUser(userId) {
  const id = typeof userId === "string" ? userId.trim().toLowerCase() : "";
  if (!id) return GUEST_SCOPE;
  return `acct-${hashText(id, 2166136261)}${hashText(id, 3735928559)}`;
}

function storageKey(scope) {
  return `${STORAGE_PREFIX}${scope || GUEST_SCOPE}`;
}

function sanitize(value) {
  const clean = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return clean;
  for (const [id, entry] of Object.entries(value)) {
    if (!KNOWN_IDS.has(id) || !entry || typeof entry !== "object") continue;
    if (!TUTORIAL_STATUSES.includes(entry.status)) continue;
    clean[id] = { status: entry.status, at: typeof entry.at === "string" ? entry.at.slice(0, 40) : null };
  }
  return clean;
}

export function readTutorialPreferences(scope, storage) {
  const target = safeStorage(storage);
  if (!target) return {};
  try {
    return sanitize(JSON.parse(target.getItem(storageKey(scope)) || "{}"));
  } catch {
    return {};
  }
}

// BETA-08: only the account's own preferences count. Tutorials are no longer offered
// while signed out, and any guest choice left from an earlier version never suppresses
// a signed-in member's first-time tutorial.
export function getTutorialStatus(scope, tutorialId, storage) {
  if (!KNOWN_IDS.has(tutorialId)) return null;
  return readTutorialPreferences(scope, storage)[tutorialId]?.status || null;
}

export function setTutorialStatus(scope, tutorialId, status, storage) {
  if (!KNOWN_IDS.has(tutorialId) || !TUTORIAL_STATUSES.includes(status)) return false;
  const target = safeStorage(storage);
  if (!target) return false;
  try {
    const next = { ...readTutorialPreferences(scope, target), [tutorialId]: { status, at: new Date().toISOString() } };
    target.setItem(storageKey(scope), JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}
