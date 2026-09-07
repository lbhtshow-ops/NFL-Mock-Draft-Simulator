import assert from "node:assert/strict";
import {
  getNFLTeamCoachingStaffEvidenceInput2026,
  listNFLTeamCoachingStaffEvidenceTeams2026,
} from "../../data/footballIntelligence/nfl/teamCoaching/2026/NFLTeamCoachingStaffEvidenceRegistry2026.js";
import { createNFLTeamCoachingSchemeEvidence } from "../teamIntelligence/context/NFLTeamCoachingSchemeEvidenceContract.js";
import { synthesizeNFLTeamCoachingIntelligence } from "../teamIntelligence/context/NFLTeamCoachingIntelligence.js";

const expectedTeams = ["ARI","ATL","BAL","BUF","CAR","CHI","CIN"];
const expectedLeaders = {
  ARI:["Mike LaFleur","Nathaniel Hackett","Nick Rallis","Michael Ghobrial"],
  ATL:["Kevin Stefanski","Tommy Rees","Jeff Ulbrich","Craig Aukerman"],
  BAL:["Jesse Minter","Declan Doyle","Anthony Weaver","Anthony Levine Sr."],
  BUF:["Joe Brady","Pete Carmichael","Jim Leonhard","Jeff Rodgers"],
  CAR:["Dave Canales","Brad Idzik","Ejiro Evero","Tracy Smith"],
  CHI:["Ben Johnson","Press Taylor","Dennis Allen","Richard Hightower"],
  CIN:["Zac Taylor","Dan Pitcher","Al Golden","Darrin Simmons"],
};

const checks = {};
const check = (name, condition) => {
  checks[name] = Boolean(condition);
  assert.ok(condition, name);
};

const teams = listNFLTeamCoachingStaffEvidenceTeams2026();
check("wave1_teams_preserved", expectedTeams.every((team) => teams.includes(team)));
check("registry_expanded_beyond_wave1", teams.length >= 14);

let totalStaff = 0;
for (const team of expectedTeams) {
  const input = getNFLTeamCoachingStaffEvidenceInput2026({team, season:2026, asOf:"2026-09-06"});
  const evidence = createNFLTeamCoachingSchemeEvidence(input);
  const intel = synthesizeNFLTeamCoachingIntelligence(evidence);
  totalStaff += intel.staff.length;

  check(`${team}_available`, input.status === "AVAILABLE");
  check(`${team}_staff_nonempty`, intel.staff.length >= 20);
  check(`${team}_official_only`, intel.staff.every((x) => x.sourceType === "OFFICIAL_CLUB"));
  check(`${team}_titles_preserved`, intel.staff.every((x) => typeof x.title === "string" && x.title.length > 0));
  check(`${team}_hc`, intel.identity.headCoach === expectedLeaders[team][0]);
  check(`${team}_oc`, intel.identity.offensiveCoordinator === expectedLeaders[team][1]);
  check(`${team}_dc`, intel.identity.defensiveCoordinator === expectedLeaders[team][2]);
  check(`${team}_st`, intel.identity.specialTeamsCoordinator === expectedLeaders[team][3]);
  check(`${team}_position_coach`, intel.staff.some((x) => /COACH$|BACKS|RECEIVERS|LINEBACKERS|LINE_COACH|SECONDARY/.test(x.role)));
  check(`${team}_no_strength`, intel.strengthScore === null && intel.adjustment === null);
}

check("wave_staff_volume", totalStaff >= 150);
check("unsupported_team_unavailable", getNFLTeamCoachingStaffEvidenceInput2026({team:"MIN",season:2026}).status === "UNAVAILABLE");
check("unsupported_season_unavailable", getNFLTeamCoachingStaffEvidenceInput2026({team:"ARI",season:2025}).status === "UNAVAILABLE");

const failed = Object.entries(checks).filter(([,ok]) => !ok).map(([name]) => name);
console.log(JSON.stringify({
  suite:"NFL 2026 Official Coaching Staff Evidence Wave 1",
  version:"FIE-NFL-TEAM-COACHING-STAFF-EVIDENCE-WAVE1-2026-1.0.0",
  status:failed.length ? "FAIL" : "PASS",
  teams,
  totalStaff,
  passed:Object.values(checks).filter(Boolean).length,
  failed:failed.length,
  checks,
  failures:failed,
}, null, 2));
