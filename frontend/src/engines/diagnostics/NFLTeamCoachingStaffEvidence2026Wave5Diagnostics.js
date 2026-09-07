import assert from "node:assert/strict";
import { getNFLTeamCoachingStaffEvidenceInput2026, listNFLTeamCoachingStaffEvidenceTeams2026 } from "../../data/footballIntelligence/nfl/teamCoaching/2026/NFLTeamCoachingStaffEvidenceRegistry2026.js";
import { createNFLTeamCoachingSchemeEvidence } from "../teamIntelligence/context/NFLTeamCoachingSchemeEvidenceContract.js";
import { synthesizeNFLTeamCoachingIntelligence } from "../teamIntelligence/context/NFLTeamCoachingIntelligence.js";

const allTeams=["ARI","ATL","BAL","BUF","CAR","CHI","CIN","CLE","DAL","DEN","DET","GB","HOU","IND","JAX","KC","LAC","LAR","LV","MIA","MIN","NE","NO","NYG","NYJ","PHI","PIT","SEA","SF","TB","TEN","WAS"];
const wave5Teams=["PIT","SEA","SF","TB","TEN","WAS"];
const leaders={
 PIT:["Mike McCarthy","Brian Angelichio","Patrick Graham","Danny Crossman"],
 SEA:["Mike Macdonald","Brian Fleury","Aden Durde","Jay Harbaugh"],
 SF:["Kyle Shanahan","Klay Kubiak","Raheem Morris","Brant Boyer"],
 TB:["Todd Bowles","Zac Robinson",null,"Danny Smith"],
 TEN:["Robert Saleh","Brian Daboll","Gus Bradley","John Fassel"],
 WAS:["Dan Quinn","David Blough","Daronte Jones","Larry Izzo"],
};
const minimum={PIT:21,SEA:27,SF:28,TB:22,TEN:22,WAS:27};
const checks={}; const check=(n,c)=>{checks[n]=Boolean(c);assert.ok(c,n);};
const registryTeams=listNFLTeamCoachingStaffEvidenceTeams2026();
check("registry_has_32_teams",registryTeams.length===32);
check("all_32_teams_registered",allTeams.every(t=>registryTeams.includes(t)));
check("wave5_teams_all_registered",wave5Teams.every(t=>registryTeams.includes(t)));
check("prior_26_teams_still_registered",allTeams.slice(0,26).every(t=>registryTeams.includes(t)));
check("all_32_2026_inputs_available",allTeams.every(t=>getNFLTeamCoachingStaffEvidenceInput2026({team:t,season:2026,asOf:"2026-09-07"}).status==="AVAILABLE"));
let totalStaff=0;
for(const team of wave5Teams){
 const input=getNFLTeamCoachingStaffEvidenceInput2026({team,season:2026,asOf:"2026-09-07"});
 const evidence=createNFLTeamCoachingSchemeEvidence(input);
 const intel=synthesizeNFLTeamCoachingIntelligence(evidence);
 totalStaff+=intel.staff.length;
 check(`${team}_available`,input.status==="AVAILABLE");
 check(`${team}_staff_volume`,intel.staff.length>=minimum[team]);
 check(`${team}_official_only`,intel.staff.every(x=>x.sourceType==="OFFICIAL_CLUB"));
 check(`${team}_titles_preserved`,intel.staff.every(x=>typeof x.title==="string"&&x.title.length>0));
 check(`${team}_hc`,intel.identity.headCoach===leaders[team][0]);
 check(`${team}_oc`,intel.identity.offensiveCoordinator===leaders[team][1]);
 if(team==="TB") check("TB_no_fabricated_dc",intel.identity.defensiveCoordinator==null);
 else check(`${team}_dc`,intel.identity.defensiveCoordinator===leaders[team][2]);
 check(`${team}_st`,intel.identity.specialTeamsCoordinator===leaders[team][3]);
 check(`${team}_position_coach`,intel.staff.some(x=>/COACH$|BACKS|RECEIVERS|LINEBACKERS|LINE_COACH|SECONDARY/.test(x.role)));
 check(`${team}_no_strength`,intel.strengthScore===null&&intel.adjustment===null);
}
check("wave5_staff_volume",totalStaff>=147);
check("unknown_team_unavailable",getNFLTeamCoachingStaffEvidenceInput2026({team:"XXX",season:2026}).status==="UNAVAILABLE");
check("unsupported_season_unavailable",getNFLTeamCoachingStaffEvidenceInput2026({team:"PIT",season:2025}).status==="UNAVAILABLE");
const failures=Object.entries(checks).filter(([,ok])=>!ok).map(([n])=>n);
console.log(JSON.stringify({suite:"NFL 2026 Official Coaching Staff Evidence Wave 5",version:"FIE-NFL-TEAM-COACHING-STAFF-EVIDENCE-WAVE5-2026-1.0.0",status:failures.length?"FAIL":"PASS",teams:wave5Teams,registryTeams,totalStaff,passed:Object.values(checks).filter(Boolean).length,failed:failures.length,checks,failures},null,2));
