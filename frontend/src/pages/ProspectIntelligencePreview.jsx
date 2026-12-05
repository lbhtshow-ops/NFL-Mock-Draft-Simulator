// BETA-13 development-only preview: the real Prospect Intelligence workspace for one inventory prospect, so the
// season table, fact delivery states and mobile layout can be verified in a browser without a saved draft.
// ?ref=<application prospect ref>&user=<test member id> routes fact delivery to the local verification backend
// with a test identity header (development builds only; production builds compile this route out).
import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import P28ProspectIntelligenceLoader from "../components/p28/P28ProspectIntelligenceLoader.jsx";
// The same stylesheets the Draft Room loads, so the preview renders exactly as members see it.
import "../styles/p28-active.css";
import "../styles/p28-draft-room-polish.css";
import "../styles/p28-beta07e.css";
import { listApplicationProspects } from "../data/footballIntelligence/prospectCatalog/ApplicationProspectCatalog.js";

export default function ProspectIntelligencePreview() {
  const [params] = useSearchParams();
  const ref = params.get("ref") || "";
  const user = params.get("user") || "";
  if (import.meta.env.DEV && user) {
    globalThis.__LBHT_DEV_FACT_GET__ = async (path) => {
      const response = await fetch(`/api${path}`, { headers: { "X-Test-User": user } });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { response: { status: response.status, headers: { "retry-after": response.headers.get("retry-after") }, data } });
      return { data };
    };
  }
  const entry = useMemo(() => listApplicationProspects().find((p) => p.applicationProspectRef === ref) || null, [ref]);
  if (!entry) return <main className="p28-route-state" role="status">Development preview: add ?ref=app-prospect:2027:&lt;slug&gt;</main>;
  const player = { applicationProspectRef: entry.applicationProspectRef, name: entry.identity?.displayName, position: entry.identity?.officialPosition, school: entry.identity?.program?.displayName, college: entry.identity?.program?.displayName };
  return <P28ProspectIntelligenceLoader player={player} team={null} currentPick={null} onClose={() => {}} />;
}
