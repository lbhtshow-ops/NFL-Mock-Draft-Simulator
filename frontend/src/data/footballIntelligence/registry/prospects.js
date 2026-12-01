// src/data/footballIntelligence/registry/prospects.js

import { prospectIds } from "./prospectIds.js";

export const prospects = {
  [prospectIds.ARCH_MANNING]: {
    id: prospectIds.ARCH_MANNING,
    draftClass: 2026,
    name: "Arch Manning",
    position: "QB",
    school: "Texas",
    aliases: {
      simulatorRank: 1,
      simulatorName: "Arch Manning",
      slug: "arch-manning",
    },
  },

  [prospectIds.LANORRIS_SELLERS]: {
    id: prospectIds.LANORRIS_SELLERS,
    draftClass: 2027,
    name: "LaNorris Sellers",
    position: "QB",
    school: "South Carolina",
    aliases: {
      simulatorRank: 5,
      simulatorName: "LaNorris Sellers",
      slug: "lanorris-sellers",
    },
  },

};

function normalizeName(name = "") {
  return String(name)
    .toLowerCase()
    .replaceAll(".", "")
    .replaceAll("'", "")
    .replaceAll("-", " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function getProspectById(prospectId) {
  if (!prospectId) return null;

  return prospects[prospectId] || null;
}

export function getProspectByName(name) {
  if (!name) return null;

  const normalizedInput = normalizeName(name);

  return (
    Object.values(prospects).find((prospect) => {
      const candidateNames = [
        prospect.name,
        prospect.aliases?.simulatorName,
        prospect.aliases?.slug,
      ].filter(Boolean);

      return candidateNames.some(
        (candidateName) =>
          normalizeName(candidateName) === normalizedInput
      );
    }) || null
  );
}

export function getProspectByRank(rank) {
  if (rank === null || rank === undefined) {
    return null;
  }

  const normalizedRank = Number(rank);

  return (
    Object.values(prospects).find(
      (prospect) =>
        Number(prospect.aliases?.simulatorRank) === normalizedRank
    ) || null
  );
}

export default prospects;