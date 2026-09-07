import assert from "node:assert/strict";
import { evaluateNFLTeamContext } from "../teamIntelligence/context/index.js";

const checks = {};
const check = (name, condition) => {
  checks[name] = Boolean(condition);
  assert.ok(condition, name);
};

for (const team of ["ARI","ATL","BAL","BUF","CAR","CHI","CIN"]) {
  const context = evaluateNFLTeamContext({team, season:2026, asOf:"2026-09-06", observations:[]});
  check(`${team}_coaching_available`, context.coaching?.status === "AVAILABLE");
  check(`${team}_staff_populated`, Array.isArray(context.coaching?.staff) && context.coaching.staff.length >= 20);
  check(`${team}_role_groups_populated`, context.coaching?.roleGroups && Object.keys(context.coaching.roleGroups).length >= 8);
  check(`${team}_no_numeric_adjustment`, context.coaching?.strengthScore === null && context.coaching?.adjustment === null);
}
const unsupported = evaluateNFLTeamContext({team:"XXX",season:2026,asOf:"2026-09-06",observations:[]});
check("unknown_team_not_accidentally_populated", !unsupported.coaching?.staff?.length);

const failed = Object.entries(checks).filter(([,ok]) => !ok).map(([name]) => name);
console.log(JSON.stringify({
  suite:"NFL Team Context Coaching Staff Registry Integration Wave 1",
  version:"FIE-NFL-TEAM-CONTEXT-COACHING-STAFF-WAVE1-2026-1.0.0",
  status:failed.length ? "FAIL" : "PASS",
  passed:Object.values(checks).filter(Boolean).length,
  failed:failed.length,
  checks,
  failures:failed,
}, null, 2));
