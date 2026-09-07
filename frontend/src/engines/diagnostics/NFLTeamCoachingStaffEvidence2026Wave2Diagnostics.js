import assert from "node:assert/strict";
import {
  getNFLTeamCoachingStaffEvidenceInput2026,
  listNFLTeamCoachingStaffEvidenceTeams2026,
} from "../../data/footballIntelligence/nfl/teamCoaching/2026/NFLTeamCoachingStaffEvidenceRegistry2026.js";
import { createNFLTeamCoachingSchemeEvidence } from "../teamIntelligence/context/NFLTeamCoachingSchemeEvidenceContract.js";
import { synthesizeNFLTeamCoachingIntelligence } from "../teamIntelligence/context/NFLTeamCoachingIntelligence.js";

const wave2Teams = ["CLE","DAL","DEN","DET","GB","HOU","IND"];
const expectedLeaders = {
  CLE:["Todd Monken","Travis Switzer","Mike Rutenberg","Byron Storer"],
  DAL:["Brian Schottenheimer","Klayton Adams","Christian Parker","Nick Sorensen"],
  DEN:["Sean Payton","Davis Webb","Vance Joseph","Darren Rizzi"],
  DET:["Dan Campbell","Drew Petzing","Kelvin Sheppard","Dave Fipp"],
  GB:["Matt LaFleur","Adam Stenavich","Jonathan Gannon","Cam Achord"],
  HOU:["DeMeco Ryans","Nick Caley","Matt Burke","Frank Ross"],
  IND:["Shane Steichen","Jim Bob Cooter","Lou Anarumo","Brian Mason"],
};

const expectedMinimumStaff = {
  CLE:29, DAL:25, DEN:27, DET:24, GB:25, HOU:26, IND:25,
};

const checks = {};
const check = (name, condition) => {
  checks[name] = Boolean(condition);
  assert.ok(condition, name);
};

const registryTeams = listNFLTeamCoachingStaffEvidenceTeams2026();
check("wave2_teams_preserved", wave2Teams.every((team) => registryTeams.includes(team)));
check("registry_expanded_beyond_wave2", registryTeams.length >= 20);
check("wave2_teams_all_registered", wave2Teams.every((team) => registryTeams.includes(team)));
check("wave1_teams_still_registered", ["ARI","ATL","BAL","BUF","CAR","CHI","CIN"].every((team) => registryTeams.includes(team)));

let totalStaff = 0;
for (const team of wave2Teams) {
  const input = getNFLTeamCoachingStaffEvidenceInput2026({team, season:2026, asOf:"2026-09-06"});
  const evidence = createNFLTeamCoachingSchemeEvidence(input);
  const intel = synthesizeNFLTeamCoachingIntelligence(evidence);
  totalStaff += intel.staff.length;

  check(`${team}_available`, input.status === "AVAILABLE");
  check(`${team}_staff_volume`, intel.staff.length >= expectedMinimumStaff[team]);
  check(`${team}_official_only`, intel.staff.every((x) => x.sourceType === "OFFICIAL_CLUB"));
  check(`${team}_titles_preserved`, intel.staff.every((x) => typeof x.title === "string" && x.title.length > 0));
  check(`${team}_hc`, intel.identity.headCoach === expectedLeaders[team][0]);
  check(`${team}_oc`, intel.identity.offensiveCoordinator === expectedLeaders[team][1]);
  check(`${team}_dc`, intel.identity.defensiveCoordinator === expectedLeaders[team][2]);
  check(`${team}_st`, intel.identity.specialTeamsCoordinator === expectedLeaders[team][3]);
  check(`${team}_position_coach`, intel.staff.some((x) => /COACH$|BACKS|RECEIVERS|LINEBACKERS|LINE_COACH|SECONDARY/.test(x.role)));
  check(`${team}_no_strength`, intel.strengthScore === null && intel.adjustment === null);
}

check("wave2_staff_volume", totalStaff >= 175);
check("unknown_team_unavailable", getNFLTeamCoachingStaffEvidenceInput2026({team:"XXX",season:2026}).status === "UNAVAILABLE");
check("unsupported_season_unavailable", getNFLTeamCoachingStaffEvidenceInput2026({team:"CLE",season:2025}).status === "UNAVAILABLE");

const failed = Object.entries(checks).filter(([,ok]) => !ok).map(([name]) => name);
console.log(JSON.stringify({
  suite:"NFL 2026 Official Coaching Staff Evidence Wave 2",
  version:"FIE-NFL-TEAM-COACHING-STAFF-EVIDENCE-WAVE2-2026-1.0.0",
  status:failed.length ? "FAIL" : "PASS",
  teams:wave2Teams,
  registryTeams,
  totalStaff,
  passed:Object.values(checks).filter(Boolean).length,
  failed:failed.length,
  checks,
  failures:failed,
}, null, 2));
