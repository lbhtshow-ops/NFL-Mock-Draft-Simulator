import assert from "node:assert/strict";
import { getTeamAIProfile } from "../src/engines/TeamProfiles.js";

const cases = [
  ["BAL", "Baltimore Ravens", "best-player-available", 6],
  ["LAR", "Los Angeles Rams", "aggressive", 8],
  ["PIT", "Pittsburgh Steelers", "physical-conservative", 4],
];

for (const [abbreviation, name, style, aggression] of cases) {
  const result = getTeamAIProfile({ abbreviation, name });
  assert.equal(result.teamBuildingStyle, style);
  assert.equal(result.aggression, aggression);
  console.log(`PASS ${abbreviation} -> ${style}, aggression=${aggression}`);
}

console.log("MDS_4F_TEAM_PROFILE_RESOLVER_PRESERVED");
