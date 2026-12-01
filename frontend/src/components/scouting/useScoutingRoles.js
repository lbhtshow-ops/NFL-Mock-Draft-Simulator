import { useEffect, useState } from "react";
import "../../styles/lbht-scouting.css";
import { lbhtApi, lbhtMemberAuth } from "../../auth/lbhtApi.js";

// BETA-09A: role-aware navigation for the Scouting Contributor Platform.
// Only decides whether to SHOW entry points; every workspace and action is still
// authorized server-side. Signed-out visitors and members without a role see nothing.
// Uses GET /me/scouting-roles; if a backend predates it (404), falls back to the
// existing read endpoints (200 = role present).
const NONE = Object.freeze({ ready: true, contentAdministrator: false, contributor: false });

async function probe(path) {
  try { await lbhtApi.get(path); return true; } catch { return false; }
}

export function useScoutingRoles() {
  const [roles, setRoles] = useState({ ready: false, contentAdministrator: false, contributor: false });
  useEffect(() => {
    let active = true;
    const resolve = async (session) => {
      if (!session?.user?.id) { if (active) setRoles(NONE); return; }
      try {
        const response = await lbhtApi.get("/me/scouting-roles");
        if (active) setRoles({ ready: true, contentAdministrator: Boolean(response.data?.content_administrator), contributor: Boolean(response.data?.contributor) });
      } catch (error) {
        if (error?.response?.status !== 404) { if (active) setRoles(NONE); return; }
        const [admin, contributor] = await Promise.all([probe("/admin/scouting/organizations"), probe("/contributor/scouting/me")]);
        if (active) setRoles({ ready: true, contentAdministrator: admin, contributor });
      }
    };
    Promise.resolve().then(() => lbhtMemberAuth.getSession()).then(resolve).catch(() => { if (active) setRoles(NONE); });
    let unsubscribe = () => {};
    try { unsubscribe = lbhtMemberAuth.subscribe((_event, session) => { resolve(session); }); } catch { /* session events unavailable */ }
    return () => { active = false; unsubscribe(); };
  }, []);
  return roles;
}

// Small link group used on the landing page and in the Draft Room.
export function scoutingLinks(roles) {
  const links = [];
  if (roles.contentAdministrator) links.push({ to: "/admin/scouting", label: "Scouting Administration" });
  if (roles.contributor) links.push({ to: "/contributor/scouting", label: "Contributor Workspace" });
  return links;
}
