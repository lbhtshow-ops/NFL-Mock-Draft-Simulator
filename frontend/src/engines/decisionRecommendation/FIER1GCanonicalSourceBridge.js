import {
  G2F4_DIRECTIONAL_RELATION_EVIDENCE_REGISTRY,
} from "./CanonicalNFLDirectionalRelationEvidenceRegistryG2F4.js";

import {
  createNormalizedSchemeRoleEvidenceLedgerG2C1C4,
} from "../schemeRole/realProspects/CanonicalNormalizedSchemeRoleEvidenceG2C1C4.js";

import {
  G2C_1D1B6_EVIDENCE_RECORDS,
} from "../schemeCompatibility/teamSemantics/evidence/CanonicalNFLTeamSchemeSemanticEvidenceFinalTargetedPassG2C1D1B6Data.js";

import {
  verifyFIER1GCanonicalEvidence,
} from "./FIER1GCanonicalEvidenceAdapter.js";

export const FIE_R1G_SOURCE_BRIDGE_VERSION =
  "FIE-R1G-CANONICAL-SOURCE-BRIDGE-0.2.0-LOCAL";

const freeze = value => Object.freeze(value);

const unique = values => [...new Set(values)];

export function readFIER1GCanonicalRelationships({
  relations = G2F4_DIRECTIONAL_RELATION_EVIDENCE_REGISTRY,
  prospectLedger = createNormalizedSchemeRoleEvidenceLedgerG2C1C4(),
  teamLedger = G2C_1D1B6_EVIDENCE_RECORDS,
  evidenceByClaim = {},
} = {}) {
  if (!Array.isArray(relations) ||
      !Array.isArray(prospectLedger) ||
      !Array.isArray(teamLedger)) {
    throw new Error("R1G_INVALID_CANONICAL_COLLECTION");
  }

  return freeze(relations.map(relation => {
    const issues = [];
    const prospectRecords = [];
    const teamRecords = [];

    const claimId = [
      relation?.playerRef,
      relation?.teamAbbreviation,
      relation?.prospectDimension,
      relation?.semanticFamily,
    ].join("::");

    if (!relation?.playerRef ||
        !relation?.teamAbbreviation ||
        !relation?.prospectDimension ||
        !relation?.semanticFamily) {
      issues.push("INVALID_RELATION_IDENTITY");
    }

    const prospectRefs = relation?.prospectEvidenceRefs;
    const teamRefs = relation?.teamEvidenceRefs;

    if (!Array.isArray(prospectRefs) || !prospectRefs.length ||
        !Array.isArray(teamRefs) || !teamRefs.length) {
      issues.push("BILATERAL_EVIDENCE_REQUIRED");
    }

    for (const ref of prospectRefs ?? []) {
      const matches = prospectLedger.filter(e => e.evidenceRef === ref);

      if (matches.length !== 1) {
        issues.push("PROSPECT_EVIDENCE_REFERENCE_NOT_UNIQUE");
        continue;
      }

      const record = matches[0];

      if (record.subject?.displayName !== relation.prospectName ||
          record.dimensionCode !== relation.prospectDimension ||
          !record.provenance?.sourceRef ||
          !record.provenance?.publisher ||
          !record.provenance?.url ||
          !record.provenance?.acquiredAt ||
          !record.claim) {
        issues.push("PROSPECT_EVIDENCE_CONTEXT_INVALID");
        continue;
      }

      prospectRecords.push(record);
    }

    for (const ref of teamRefs ?? []) {
      const matches = teamLedger.filter(e => e.eref === ref);

      if (matches.length !== 1) {
        issues.push("TEAM_EVIDENCE_REFERENCE_NOT_UNIQUE");
        continue;
      }

      const record = matches[0];

      if (record.team !== relation.teamAbbreviation ||
          record.family !== relation.semanticFamily ||
          !["SUPPORTED", "PARTIALLY_SUPPORTED"].includes(record.state) ||
          !record.source ||
          !record.claim) {
        issues.push("TEAM_EVIDENCE_CONTEXT_INVALID");
        continue;
      }

      teamRecords.push(record);
    }

    // Canonical records contain provenance and support metadata,
    // not authenticated independent R1-F evidence identities.
    // Never fabricate recordId, sourceId, publisherId or stance.
    const corroboration = verifyFIER1GCanonicalEvidence({
      claim: {
        claimId,
        playerRef: relation.playerRef,
        teamAbbreviation: relation.teamAbbreviation,
        semanticFamily: relation.semanticFamily,
      },
      evidenceRecords: Array.isArray(evidenceByClaim?.[claimId])
        ? evidenceByClaim[claimId]
        : [],
    });

    return freeze({
      contract: "FIER1GCanonicalSourceRelationship",
      version: FIE_R1G_SOURCE_BRIDGE_VERSION,
      claimId,
      playerRef: relation.playerRef ?? null,
      teamAbbreviation: relation.teamAbbreviation ?? null,
      prospectDimension: relation.prospectDimension ?? null,
      semanticFamily: relation.semanticFamily ?? null,
      prospectEvidenceRefs: freeze(prospectRecords.map(e => e.evidenceRef)),
      teamEvidenceRefs: freeze(teamRecords.map(e => e.eref)),
      prospectEvidence: freeze(prospectRecords),
      teamEvidence: freeze(teamRecords),
      sourceConnectionState: issues.length
        ? "UNRESOLVED"
        : "CANONICAL_REFERENCES_RESOLVED",
      issues: freeze(unique(issues)),
      corroboration,
      governance: freeze({
        canonicalSourceConnected: issues.length === 0,
        independentFootballEvidenceVerified:
          corroboration.governance.footballClaimIndependentlyVerified,
        recommendationAuthorized: false,
        cpuSelectionAuthorized: false,
        draftWritesAuthorized: false,
        productionEnabled: false,
      }),
    });
  }));
}
