import schoolLogos from "../schools/schoolLogos.js";
import { prospectIds } from "../footballIntelligence/registry/prospectIds.js";

const prospects = [
  {
    id: prospectIds.ARCH_MANNING,
    canonicalId: prospectIds.ARCH_MANNING,
    playerId: prospectIds.ARCH_MANNING,
    prospectId: prospectIds.ARCH_MANNING,
    rank: 1,
    player: "Arch Manning",
    position: "QB",
    school: "Texas",
    age: 21,
    logo: schoolLogos["Texas"],
    grade: "94.2",
    tier: "Elite",
    projection: "Top 3",
  },
  {
    id: prospectIds.LANORRIS_SELLERS,
    canonicalId: prospectIds.LANORRIS_SELLERS,
    playerId: prospectIds.LANORRIS_SELLERS,
    prospectId: prospectIds.LANORRIS_SELLERS,
    rank: 5,
    player: "LaNorris Sellers",
    position: "QB",
    school: "South Carolina",
    age: 21,
    logo: schoolLogos["South Carolina"],
    grade: "92.4",
    tier: "Elite",
    projection: "Top 10",
  },
];

export default prospects;
