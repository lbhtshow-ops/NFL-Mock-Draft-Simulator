import { useCallback, useEffect, useState } from "react";
import { lbhtMemberAuth } from "../../auth/lbhtApi.js";
import { GUEST_SCOPE, getTutorialStatus, setTutorialStatus, tutorialScopeForUser } from "./tutorialPreferences.js";

// Resolves the tutorial preference scope from the LBHT session (account id only;
// the session token is never read or stored here).
// null while authentication initializes; GUEST_SCOPE when signed out (or when the
// session cannot be read); otherwise the account's one-way scope key.
export function useTutorialScope() {
  const [scope, setScope] = useState(null);
  useEffect(() => {
    let active = true;
    Promise.resolve()
      .then(() => lbhtMemberAuth.getSession())
      .then((session) => { if (active) setScope(tutorialScopeForUser(session?.user?.id)); })
      .catch(() => { if (active) setScope(GUEST_SCOPE); });
    let unsubscribe = () => {};
    try {
      unsubscribe = lbhtMemberAuth.subscribe((_event, session) => { if (active) setScope(tutorialScopeForUser(session?.user?.id)); });
    } catch { /* session events unavailable */ }
    return () => { active = false; unsubscribe(); };
  }, []);
  return scope;
}

// BETA-08: tutorials are offered only to signed-in LBHT members, and only once
// authentication has finished initializing. Signed-out visitors get no prompts, no
// tours and no stored tutorial choices.
// status: undefined while authentication initializes or when signed out, then
// null | "completed" | "skipped" for the signed-in account.
export function useTutorial(tutorialId) {
  const scope = useTutorialScope();
  const [revision, setRevision] = useState(0);
  const ready = scope !== null;
  const available = ready && scope !== GUEST_SCOPE;
  const status = available ? getTutorialStatus(scope, tutorialId) : undefined;
  const record = useCallback((next) => {
    if (scope === null || scope === GUEST_SCOPE) return;
    setTutorialStatus(scope, tutorialId, next);
    setRevision((value) => value + 1);
  }, [scope, tutorialId]);
  return {
    ready,
    available,
    status,
    revision,
    shouldPrompt: available && status === null,
    markCompleted: () => record("completed"),
    markSkipped: () => record("skipped"),
  };
}
