import assert from "node:assert/strict";

import {
  createExecutiveProfile,
} from "../../data/footballIntelligence/fid/contracts/ExecutiveProfileContract.js";

import {
  NFL_EXECUTIVE_INTELLIGENCE_STATUS,
  validateCanonicalNFLExecutiveIntelligenceResult,
} from "../teamIntelligence/executive/CanonicalNFLExecutiveIntelligenceContract.js";

import {
  evaluateCanonicalNFLExecutiveIntelligence,
} from "../teamIntelligence/executive/CanonicalNFLExecutiveIntelligenceService.js";

function verification() {
  return {
    state: "UNVERIFIED",
    confidence: "UNSPECIFIED",
  };
}

function period() {
  return {
    startedAt: "2026-01-01",
    endedAt: null,
  };
}

function profileFixture({
  includeAuthority = true,
  includeDecisionHistory = true,
} = {}) {
  return createExecutiveProfile({
    executiveId: "executive-profile-1",
    personRef: "person-profile-1",
    identity: {
      displayLabel: "Example Executive",
      knownProfessionalName: "Example Executive",
    },
    executiveStatus: "ACTIVE",
    executiveRoles: [
      {
        roleId: "executive-role-1",
        roleType: "GENERAL_MANAGER",
        declaredTitle: "General Manager",
        department: "GENERAL_MANAGEMENT",
        status: "CURRENT",
        interim: false,
        acting: false,
        period: period(),
        organizationRef: "organization-1",
        teamRef: "team-1",
        verification: verification(),
      },
    ],
    roleHistory: [],
    executiveAssignments: [],
    executiveHistory: [],
    organizationHistory: [],
    teamHistory: [],
    levelHistory: [],
    departmentHistory: [],
    responsibilityHistory: includeAuthority
      ? [
          {
            responsibilityId: "responsibility-1",
            responsibilityType: "ROSTER_CONSTRUCTION",
            declaredLabel: "Roster construction",
            status: "CURRENT",
            period: period(),
            organizationRef: "organization-1",
            teamRef: "team-1",
            verification: verification(),
          },
          {
            responsibilityId: "responsibility-2",
            responsibilityType: "DRAFT_ROOM_PARTICIPATION",
            declaredLabel: "Draft room",
            status: "CURRENT",
            period: period(),
            organizationRef: "organization-1",
            teamRef: "team-1",
            verification: verification(),
          },
        ]
      : [],
    authorityDeclarations: includeAuthority
      ? [
          {
            authorityId: "authority-1",
            authorityType: "FINAL_DRAFT_AUTHORITY",
            declaredLabel: "Final draft authority",
            involvementRefs: includeDecisionHistory ? ["involvement-1"] : [],
            period: period(),
            organizationRef: "organization-1",
            teamRef: "team-1",
            verification: verification(),
          },
          {
            authorityId: "authority-2",
            authorityType: "FINAL_TRADE_AUTHORITY",
            declaredLabel: "Final trade authority",
            period: period(),
            organizationRef: "organization-1",
            teamRef: "team-1",
            verification: verification(),
          },
        ]
      : [],
    decisionInvolvement: includeDecisionHistory
      ? [
          {
            involvementId: "involvement-1",
            involvementType: "DRAFT_SELECTION",
            recordRef: "draft-selection-1",
            declaredRole: "Final authority",
            period: period(),
            organizationRef: "organization-1",
            teamRef: "team-1",
          },
        ]
      : [],
    draftInvolvementRefs: includeDecisionHistory ? ["draft-selection-1"] : [],
    transactionInvolvementRefs: [],
    rosterDecisionRefs: [],
    contractDecisionRefs: [],
    hiringDecisionRefs: [],
    firingDecisionRefs: [],
    promotionDecisionRefs: [],
    relationshipRefs: ["relationship-1"],
    sourceRefs: ["source-1"],
    evidenceRefs: ["evidence-1"],
    verification: verification(),
    lifecycle: { status: "ACTIVE" },
    provenance: { createdBy: "diagnostics", createdAt: "2026-09-07" },
    versioning: { profileVersion: 1 },
  });
}

function regimeFixture({ resolved = true } = {}) {
  return {
    contract: "CanonicalNFLRegimeAttributionResult",
    contractVersion: "FIE-NFL-REGIME-ATTRIBUTION-1.0.0",
    team: "BAL",
    season: 2026,
    asOf: "2026-09-07",
    regime: {
      regimeId: resolved ? "nfl-regime:BAL:2026:2026-01-01" : null,
      leadershipPersonRefs: resolved ? ["person-profile-1"] : [],
    },
    readiness: {
      attributionReady: resolved,
    },
  };
}

export function runCanonicalNFLExecutiveIntelligenceDiagnostics() {
  const checks = [];

  const check = (name, fn) => {
    try {
      fn();
      checks.push({ name, status: "PASS" });
    } catch (error) {
      checks.push({
        name,
        status: "FAIL",
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };

  const completeProfile = profileFixture();
  const complete = evaluateCanonicalNFLExecutiveIntelligence({
    executiveProfile: completeProfile,
    regimeAttribution: regimeFixture(),
  });

  const noDecisionHistory = evaluateCanonicalNFLExecutiveIntelligence({
    executiveProfile: profileFixture({ includeDecisionHistory: false }),
    regimeAttribution: regimeFixture(),
  });

  const noAuthority = evaluateCanonicalNFLExecutiveIntelligence({
    executiveProfile: profileFixture({ includeAuthority: false }),
    regimeAttribution: regimeFixture(),
  });

  const noRegime = evaluateCanonicalNFLExecutiveIntelligence({
    executiveProfile: completeProfile,
    regimeAttribution: regimeFixture({ resolved: false }),
  });

  const invalidProfile = evaluateCanonicalNFLExecutiveIntelligence({
    executiveProfile: null,
    regimeAttribution: regimeFixture(),
  });

  check("complete_contract_valid", () => {
    assert.equal(validateCanonicalNFLExecutiveIntelligenceResult(complete).valid, true);
  });

  check("canonical_identity_preserved", () => {
    assert.equal(complete.executiveId, "executive-profile-1");
    assert.equal(complete.personRef, "person-profile-1");
  });

  check("regime_attribution_preserved_when_person_matches", () => {
    assert.equal(complete.regimeId, "nfl-regime:BAL:2026:2026-01-01");
    assert.equal(complete.readiness.regimeReady, true);
  });

  check("authority_is_preserved_as_evidence_not_quality", () => {
    assert.ok(complete.currentContext.currentAuthorityTypes.includes("FINAL_DRAFT_AUTHORITY"));
    assert.equal(complete.governance.authorityIsNotDecisionQuality, true);
  });

  check("responsibility_is_preserved_as_evidence_not_tendency", () => {
    assert.ok(
      complete.currentContext.currentResponsibilityTypes.includes(
        "ROSTER_CONSTRUCTION"
      )
    );
    assert.equal(complete.governance.responsibilityIsNotTendency, true);
  });

  check("draft_domain_maps_canonical_authority_and_involvement", () => {
    assert.ok(complete.decisionDomains.DRAFT.authorityTypes.includes("FINAL_DRAFT_AUTHORITY"));
    assert.ok(complete.decisionDomains.DRAFT.involvementTypes.includes("DRAFT_SELECTION"));
    assert.ok(complete.decisionDomains.DRAFT.recordRefs.includes("draft-selection-1"));
  });

  check("trade_authority_does_not_invent_trade_behavior", () => {
    assert.ok(complete.decisionDomains.TRADE.authorityTypes.includes("FINAL_TRADE_AUTHORITY"));
    assert.equal(complete.derivedBehavior.tradePhilosophy, null);
    assert.equal(complete.derivedBehavior.riskTolerance, null);
  });

  check("behavioral_inference_remains_unready_even_with_decision_history", () => {
    assert.equal(complete.readiness.decisionHistoryReady, true);
    assert.equal(complete.readiness.behavioralInferenceReady, false);
  });

  check("missing_decision_history_is_explicit_not_neutral_behavior", () => {
    assert.equal(noDecisionHistory.readiness.decisionHistoryReady, false);
    assert.ok(
      noDecisionHistory.missingEvidence.includes(
        "GOVERNED_EXECUTIVE_DECISION_HISTORY_REQUIRED"
      )
    );
    assert.equal(noDecisionHistory.derivedBehavior.draftPhilosophy, null);
  });

  check("missing_authority_fails_to_partial_intelligence", () => {
    assert.equal(noAuthority.status, NFL_EXECUTIVE_INTELLIGENCE_STATUS.UNAVAILABLE);
    assert.equal(noAuthority.readiness.authorityEvidenceReady, false);
  });

  check("missing_regime_is_explicit_but_does_not_destroy_fid_evidence", () => {
    assert.equal(noRegime.regimeId, null);
    assert.equal(noRegime.readiness.regimeReady, false);
    assert.ok(noRegime.currentContext.roleTypes.includes("GENERAL_MANAGER"));
    assert.ok(noRegime.missingEvidence.includes("CANONICAL_REGIME_ATTRIBUTION_REQUIRED"));
  });

  check("invalid_profile_fails_closed", () => {
    assert.equal(invalidProfile.status, NFL_EXECUTIVE_INTELLIGENCE_STATUS.UNAVAILABLE);
    assert.equal(invalidProfile.executiveId, null);
    assert.ok(
      invalidProfile.missingEvidence.includes(
        "VALID_CANONICAL_EXECUTIVE_PROFILE_REQUIRED"
      )
    );
  });

  check("legacy_tendencies_are_explicitly_unauthorized", () => {
    assert.equal(complete.governance.legacyExecutiveObjectsAreNotCanonicalInputs, true);
    assert.equal(complete.governance.legacyNumericTendenciesUnauthorized, true);
    assert.equal(complete.governance.legacyInfluenceStrengthUnauthorized, true);
  });

  check("no_numeric_executive_score_or_grade", () => {
    assert.equal(complete.governance.numericExecutiveScoreUnauthorized, true);
    assert.equal(complete.governance.executiveGradeUnauthorized, true);
    assert.equal("score" in complete, false);
    assert.equal("grade" in complete, false);
  });

  check("downstream_decisions_remain_unauthorized", () => {
    assert.equal(complete.governance.teamFitUnauthorized, true);
    assert.equal(complete.governance.draftDecisionUnauthorized, true);
    assert.equal(complete.governance.tradeDecisionUnauthorized, true);
    assert.equal(complete.governance.cpuBehaviorUnauthorized, true);
  });

  check("canonical_source_and_evidence_refs_preserved", () => {
    assert.deepEqual(complete.sourceRefs, ["source-1"]);
    assert.deepEqual(complete.evidenceRefs, ["evidence-1"]);
    assert.deepEqual(complete.relationshipRefs, ["relationship-1"]);
  });

  const passed = checks.filter((item) => item.status === "PASS").length;
  const failed = checks.length - passed;

  return Object.freeze({
    suite: "Canonical NFL Executive Intelligence Foundation",
    version: "FIE-NFL-EXECUTIVE-INTELLIGENCE-DIAGNOSTICS-1.0.0",
    status: failed === 0 ? "PASS" : "FAIL",
    total: checks.length,
    passed,
    failed,
    checks: Object.freeze(checks),
    architecture: Object.freeze({
      canonicalInput: "FID_EXECUTIVE_PROFILE",
      regimeInput: "CANONICAL_NFL_REGIME_ATTRIBUTION",
      legacyExecutiveObjectsCanonical: false,
      behavioralInferenceAuthorized: false,
      numericExecutiveScoringAuthorized: false,
      downstreamDecisionSupportAuthorized: false,
    }),
    samples: Object.freeze({
      complete,
      noDecisionHistory,
      noAuthority,
      noRegime,
      invalidProfile,
    }),
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = runCanonicalNFLExecutiveIntelligenceDiagnostics();
  console.dir(result, { depth: 8 });
  if (result.failed > 0) process.exitCode = 1;
}

export default runCanonicalNFLExecutiveIntelligenceDiagnostics;
