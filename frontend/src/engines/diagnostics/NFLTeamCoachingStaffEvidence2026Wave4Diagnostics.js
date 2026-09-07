import assert from "node:assert/strict";
import { getNFLTeamCoachingStaffEvidenceInput2026, listNFLTeamCoachingStaffEvidenceTeams2026 } from "../../data/footballIntelligence/nfl/teamCoaching/2026/NFLTeamCoachingStaffEvidenceRegistry2026.js";
import { createNFLTeamCoachingSchemeEvidence } from "../teamIntelligence/context/NFLTeamCoachingSchemeEvidenceContract.js";
import { synthesizeNFLTeamCoachingIntelligence } from "../teamIntelligence/context/NFLTeamCoachingIntelligence.js";

const wave4Teams=["MIN","NE","NO","NYG","NYJ","PHI"];
const leaders={
 MIN:["Kevin O'Connell","Wes Phillips","Brian Flores","Matt Daniels"],
 NE:["Mike Vrabel","Josh McDaniels","Zak Kuhr","Jeremy Springer"],
 NO:["Kellen Moore","Doug Nussmeier","Brandon Staley","Phil Galiano"],
 NYG:["John Harbaugh","Matt Nagy","Dennard Wilson","Chris Horton"],
 NYJ:["Aaron Glenn","Frank Reich","Brian Duker","Chris Banjo"],
 PHI:["Nick Sirianni","Sean Mannion","Vic Fangio","Michael Clay"],
};
const minimum={MIN:27,NE:23,NO:25,NYG:23,NYJ:27,PHI:27};
const checks={}; const check=(n,c)=>{checks[n]=Boolean(c);assert.ok(c,n);};
const registryTeams=listNFLTeamCoachingStaffEvidenceTeams2026();
check("wave4_teams_preserved",wave4Teams.every(t=>registryTeams.includes(t)));check("registry_expanded_beyond_wave4",registryTeams.length>=32);
check("wave4_teams_all_registered",wave4Teams.every(t=>registryTeams.includes(t)));
check("prior_20_teams_still_registered",["ARI","ATL","BAL","BUF","CAR","CHI","CIN","CLE","DAL","DEN","DET","GB","HOU","IND","JAX","KC","LAC","LAR","LV","MIA"].every(t=>registryTeams.includes(t)));
let totalStaff=0;
for(const team of wave4Teams){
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
 check(`${team}_dc`,intel.identity.defensiveCoordinator===leaders[team][2]);
 check(`${team}_st`,intel.identity.specialTeamsCoordinator===leaders[team][3]);
 check(`${team}_position_coach`,intel.staff.some(x=>/COACH$|BACKS|RECEIVERS|LINEBACKERS|LINE_COACH|SECONDARY/.test(x.role)));
 check(`${team}_no_strength`,intel.strengthScore===null&&intel.adjustment===null);
}
check("wave4_staff_volume",totalStaff>=152);
check("unknown_team_unavailable",getNFLTeamCoachingStaffEvidenceInput2026({team:"XXX",season:2026}).status === "UNAVAILABLE");
check("unsupported_season_unavailable",getNFLTeamCoachingStaffEvidenceInput2026({team:"MIN",season:2025}).status==="UNAVAILABLE");
const failures=Object.entries(checks).filter(([,ok])=>!ok).map(([n])=>n);
console.log(JSON.stringify({suite:"NFL 2026 Official Coaching Staff Evidence Wave 4",version:"FIE-NFL-TEAM-COACHING-STAFF-EVIDENCE-WAVE4-2026-1.0.0",status:failures.length?"FAIL":"PASS",teams:wave4Teams,registryTeams,totalStaff,passed:Object.values(checks).filter(Boolean).length,failed:failures.length,checks,failures},null,2));
