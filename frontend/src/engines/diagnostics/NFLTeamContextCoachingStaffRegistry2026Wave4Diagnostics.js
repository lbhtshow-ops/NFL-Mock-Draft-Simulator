import assert from "node:assert/strict";
import { evaluateNFLTeamContext } from "../teamIntelligence/context/index.js";
const checks={}; const check=(n,c)=>{checks[n]=Boolean(c);assert.ok(c,n);};
for(const team of ["MIN","NE","NO","NYG","NYJ","PHI"]){
 const context=evaluateNFLTeamContext({team,season:2026,asOf:"2026-09-07",observations:[]});
 check(`${team}_coaching_available`,context.coaching?.status==="AVAILABLE");
 check(`${team}_staff_populated`,Array.isArray(context.coaching?.staff)&&context.coaching.staff.length>=20);
 check(`${team}_role_groups_populated`,context.coaching?.roleGroups&&Object.keys(context.coaching.roleGroups).length>=8);
 check(`${team}_no_numeric_adjustment`,context.coaching?.strengthScore===null&&context.coaching?.adjustment===null);
}
const unsupported = evaluateNFLTeamContext({team:"XXX",season:2026,asOf:"2026-09-07",observations:[]});
check("unknown_team_not_accidentally_populated",!unsupported.coaching?.staff?.length);
const failures=Object.entries(checks).filter(([,ok])=>!ok).map(([n])=>n);
console.log(JSON.stringify({suite:"NFL Team Context Coaching Staff Registry Integration Wave 4",version:"FIE-NFL-TEAM-CONTEXT-COACHING-STAFF-WAVE4-2026-1.0.0",status:failures.length?"FAIL":"PASS",passed:Object.values(checks).filter(Boolean).length,failed:failures.length,checks,failures},null,2));
