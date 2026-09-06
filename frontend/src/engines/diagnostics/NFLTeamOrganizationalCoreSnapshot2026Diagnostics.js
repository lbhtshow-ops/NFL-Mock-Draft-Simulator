import assert from "node:assert/strict";
import { evaluateNFLTeamOrganizationalKnowledge } from "../teamIntelligence/context/organization/index.js";
import {
  NFL_TEAM_ORGANIZATIONAL_CORE_SNAPSHOT_2026,
  listNFLTeamOrganizationalCoreSnapshots2026,
} from "../../data/footballIntelligence/nfl/teamOrganization/2026/index.js";

const tests = [];
const test = (name, fn) => { try { fn(); tests.push([name,true]); } catch (e) { tests.push([name,false,e.message]); } };
const teams = listNFLTeamOrganizationalCoreSnapshots2026();
const evalTeam = (abbr) => evaluateNFLTeamOrganizationalKnowledge(NFL_TEAM_ORGANIZATIONAL_CORE_SNAPSHOT_2026[abbr]);

test("all_32_teams_present", () => assert.equal(teams.length, 32));
test("unique_team_keys", () => assert.equal(new Set(teams.map(x=>x.team)).size, 32));
test("all_2026", () => assert.ok(teams.every(x=>x.season===2026)));
test("all_have_observations", () => assert.ok(teams.every(x=>x.observations.length>=5)));
test("all_have_gm", () => assert.ok(teams.every(x=>evalTeam(x.team).organization.leadership.generalManager)));
test("all_have_hc", () => assert.ok(teams.every(x=>evalTeam(x.team).organization.leadership.headCoach)));
test("all_have_oc", () => assert.ok(teams.every(x=>evalTeam(x.team).organization.leadership.offensiveCoordinator)));
test("all_have_dc", () => assert.ok(teams.every(x=>evalTeam(x.team).organization.leadership.defensiveCoordinator)));
test("all_have_st", () => assert.ok(teams.every(x=>evalTeam(x.team).organization.leadership.specialTeamsCoordinator)));
test("packers_no_fabricated_owner", () => assert.equal(evalTeam("GB").organization.leadership.principalOwner, null));
test("packers_policy_chairman", () => assert.equal(evalTeam("GB").organization.leadership.chairman.displayName, "Ed Policy"));
test("falcons_president_football", () => assert.equal(evalTeam("ATL").organization.leadership.presidentFootballOperations.displayName, "Matt Ryan"));
test("falcons_gm", () => assert.equal(evalTeam("ATL").organization.leadership.generalManager.displayName, "Ian Cunningham"));
test("seahawks_controlling_owner", () => assert.equal(evalTeam("SEA").organization.leadership.principalOwner.displayName, "Neeru Khosla"));
test("seahawks_chair", () => assert.equal(evalTeam("SEA").organization.leadership.chairman.displayName, "Vinod Khosla"));
test("ravens_2026_hc", () => assert.equal(evalTeam("BAL").organization.leadership.headCoach.displayName, "Jesse Minter"));
test("dolphins_2026_gm", () => assert.equal(evalTeam("MIA").organization.leadership.generalManager.displayName, "Jon-Eric Sullivan"));
test("vikings_2026_gm", () => assert.equal(evalTeam("MIN").organization.leadership.generalManager.displayName, "Nolan Teasley"));
test("no_org_scoring", () => assert.ok(teams.every(x=>evalTeam(x.team).organization.scoring.organizationalStrength===null)));
test("sources_retained", () => assert.ok(teams.every(x=>evalTeam(x.team).provenance.sourceIds.length>0)));
test("snapshot_frozen", () => assert.ok(Object.isFrozen(NFL_TEAM_ORGANIZATIONAL_CORE_SNAPSHOT_2026)));
test("team_records_frozen", () => assert.ok(teams.every(Object.isFrozen)));

const failures = tests.filter(x=>!x[1]);
console.log(JSON.stringify({suite:"NFL Team Organizational Core Snapshot 2026",version:"FIE-NFL-TEAM-ORGANIZATIONAL-CORE-SNAPSHOT-2026-1.0.0",status:failures.length?"FAIL":"PASS",passed:tests.length-failures.length,failed:failures.length,checks:Object.fromEntries(tests.map(x=>[x[0],x[1]])),failures:failures.map(x=>`${x[0]}: ${x[2]}`)},null,2));
if (failures.length) process.exitCode=1;
