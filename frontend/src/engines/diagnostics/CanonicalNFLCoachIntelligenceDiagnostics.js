import assert from "node:assert/strict";

import {
  COACH_ASSIGNMENT_STATUSES,
  COACH_EXPERIENCE_TYPES,
  COACH_FOOTBALL_LEVELS,
  COACH_PROFILE_CONFIDENCE_LEVELS,
  COACH_PROFILE_LIFECYCLE_STATUSES,
  COACH_PROFILE_VERIFICATION_STATES,
  COACH_RESPONSIBILITY_TYPES,
  COACH_UNIT_TYPES,
  COACHING_ROLE_TYPES,
  COACHING_STATUSES,
} from "../../data/footballIntelligence/fid/constants/coachProfileConstants.js";

import {
  createCoachProfile,
} from "../../data/footballIntelligence/fid/contracts/CoachProfileContract.js";

import {
  NFL_COACH_INTELLIGENCE_STATUS,
  validateCanonicalNFLCoachIntelligenceResult,
} from "../teamIntelligence/coach/CanonicalNFLCoachIntelligenceContract.js";

import {
  evaluateCanonicalNFLCoachIntelligence,
} from "../teamIntelligence/coach/CanonicalNFLCoachIntelligenceService.js";

const values = (object) => Object.values(object || {});

const pick = (object, preferred = []) => {
  const available = values(object);
  for (const value of preferred) {
    if (available.includes(value)) return value;
  }
  return available.find((value) => !["UNKNOWN", "UNSPECIFIED"].includes(value)) ||
    available[0] ||
    null;
};

const CURRENT_STATUS = pick(COACH_ASSIGNMENT_STATUSES, ["CURRENT", "REPORTED"]);
const ACTIVE_STATUS = pick(COACHING_STATUSES, ["ACTIVE"]);
const ACTIVE_LIFECYCLE = pick(COACH_PROFILE_LIFECYCLE_STATUSES, ["ACTIVE"]);
const UNVERIFIED = pick(COACH_PROFILE_VERIFICATION_STATES, ["UNVERIFIED"]);
const CONFIDENCE = pick(COACH_PROFILE_CONFIDENCE_LEVELS, [
  "UNSPECIFIED",
  "UNKNOWN",
  "MEDIUM",
]);
const HEAD_COACH = pick(COACHING_ROLE_TYPES, ["HEAD_COACH"]);
const LEVEL = pick(COACH_FOOTBALL_LEVELS, ["NFL", "PROFESSIONAL"]);
const UNIT = pick(COACH_UNIT_TYPES, ["OFFENSE", "DEFENSE"]);
const EXPERIENCE_TYPE = pick(COACH_EXPERIENCE_TYPES);
const RESPONSIBILITY_TYPE = pick(COACH_RESPONSIBILITY_TYPES);

function verification() {
  return {
    state: UNVERIFIED,
    confidence: CONFIDENCE,
  };
}

function period() {
  return {
    startedAt: "2026-01-01",
    endedAt: null,
  };
}

function profileFixture({
  includeRole = true,
  includeExperience = true,
  includeResponsibility = true,
  includeResults = true,
} = {}) {
  return createCoachProfile({
    coachId: "coach-profile-1",
    personRef: "person-profile-coach-1",
    identity: {
      displayLabel: "Example Coach",
      knownCoachingName: "Example Coach",
    },
    coachingStatus: ACTIVE_STATUS,

    coachingRoles: includeRole
      ? [
          {
            roleId: "coach-role-1",
            roleType: HEAD_COACH,
            declaredTitle: "Head Coach",
            status: CURRENT_STATUS,
            interim: false,
            unit: UNIT,
            level: LEVEL,
            period: period(),
            organizationRef: "organization-1",
            teamRef: "team-1",
            verification: verification(),
          },
        ]
      : [],

    roleHistory: [],
    coachingAssignments: [],
    coachingHistory: [],

    levelHistory: [],
    organizationHistory: [],
    teamHistory: [],

    systemExperience: includeExperience
      ? [
          {
            experienceId: "system-experience-1",
            experienceType: EXPERIENCE_TYPE,
            label: "Explicit canonical system experience",
            systemRef: "system:example-1",
            schemeRef: "scheme:example-1",
            terminologyRef: "terminology:example-1",
            philosophyRefs: ["philosophy:example-1"],
            playbookRefs: ["playbook:example-1"],
            level: LEVEL,
            unit: UNIT,
            period: period(),
            resultRefs: includeResults ? ["result:example-1"] : [],
            organizationRef: "organization-1",
            teamRef: "team-1",
            verification: verification(),
          },
        ]
      : [],

    schemeExperience: [],
    terminologyExperience: [],
    unitExperience: [],
    positionGroupExperience: [],
    coordinatorExperience: [],
    headCoachingExperience: [],
    interimExperience: [],

    responsibilityHistory: includeResponsibility
      ? [
          {
            responsibilityId: "responsibility-1",
            responsibilityType: RESPONSIBILITY_TYPE,
            declaredLabel: "Explicit coaching responsibility",
            status: CURRENT_STATUS,
            period: period(),
            organizationRef: "organization-1",
            teamRef: "team-1",
            verification: verification(),
          },
        ]
      : [],

    playingExperienceRefs: [],
    educationRefs: [],
    certificationRefs: [],
    awardRefs: [],
    recognitionRefs: [],
    milestoneRefs: [],
    philosophyRefs: ["philosophy:profile-1"],
    playbookRefs: ["playbook:profile-1"],
    eventHistory: [],
    coachTimeline: [],
    relationshipRefs: ["relationship-1"],
    sourceRefs: ["source-1"],
    evidenceRefs: ["evidence-1"],
    verification: verification(),
    provenance: {
      createdBy: "diagnostics",
      createdAt: "2026-09-07",
    },
    lifecycle: {
      status: ACTIVE_LIFECYCLE,
    },
    versioning: {
      profileVersion: 1,
    },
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
      leadershipPersonRefs: resolved ? ["person-profile-coach-1"] : [],
    },
    readiness: {
      attributionReady: resolved,
    },
  };
}

export function runCanonicalNFLCoachIntelligenceDiagnostics() {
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
  const complete = evaluateCanonicalNFLCoachIntelligence({
    coachProfile: completeProfile,
    regimeAttribution: regimeFixture(),
  });

  const noExperience = evaluateCanonicalNFLCoachIntelligence({
    coachProfile: profileFixture({ includeExperience: false }),
    regimeAttribution: regimeFixture(),
  });

  const noResponsibility = evaluateCanonicalNFLCoachIntelligence({
    coachProfile: profileFixture({ includeResponsibility: false }),
    regimeAttribution: regimeFixture(),
  });

  const noRole = evaluateCanonicalNFLCoachIntelligence({
    coachProfile: profileFixture({ includeRole: false }),
    regimeAttribution: regimeFixture(),
  });

  const noRegime = evaluateCanonicalNFLCoachIntelligence({
    coachProfile: completeProfile,
    regimeAttribution: regimeFixture({ resolved: false }),
  });

  const invalidProfile = evaluateCanonicalNFLCoachIntelligence({
    coachProfile: null,
    regimeAttribution: regimeFixture(),
  });

  check("complete_contract_valid", () => {
    assert.equal(
      validateCanonicalNFLCoachIntelligenceResult(complete).valid,
      true
    );
  });

  check("canonical_identity_preserved", () => {
    assert.equal(complete.coachId, "coach-profile-1");
    assert.equal(complete.personRef, "person-profile-coach-1");
  });

  check("regime_attribution_preserved_when_person_matches", () => {
    assert.equal(
      complete.regimeId,
      "nfl-regime:BAL:2026:2026-01-01"
    );
    assert.equal(complete.readiness.regimeReady, true);
  });

  check("current_role_is_evidence_not_quality", () => {
    assert.ok(complete.currentContext.roleTypes.length > 0);
    assert.equal(complete.governance.roleIsNotQuality, true);
    assert.equal(complete.derivedQuality.coachingQuality, null);
  });

  check("explicit_system_and_scheme_refs_are_preserved", () => {
    assert.equal(complete.schemeSystemEvidence.length, 1);
    assert.equal(
      complete.schemeSystemEvidence[0].systemRef,
      "system:example-1"
    );
    assert.equal(
      complete.schemeSystemEvidence[0].schemeRef,
      "scheme:example-1"
    );
  });

  check("scheme_experience_does_not_become_scheme_mastery", () => {
    assert.equal(complete.governance.schemeExperienceIsNotSchemeMastery, true);
    assert.equal(complete.derivedQuality.schemeQuality, null);
    assert.equal(complete.derivedBehavior.schemePhilosophy, null);
  });

  check("playbook_and_philosophy_refs_are_preserved_as_refs", () => {
    assert.ok(
      complete.schemeSystemEvidence[0].playbookRefs.includes(
        "playbook:example-1"
      )
    );
    assert.ok(
      complete.schemeSystemEvidence[0].philosophyRefs.includes(
        "philosophy:example-1"
      )
    );
  });

  check("responsibility_is_evidence_not_quality", () => {
    assert.equal(complete.responsibilityEvidence.length, 1);
    assert.equal(complete.governance.responsibilityIsNotQuality, true);
  });

  check("result_refs_do_not_become_development_quality", () => {
    assert.equal(complete.resultReferenceEvidence.length, 1);
    assert.equal(complete.readiness.developmentOutcomeEvidenceReady, false);
    assert.equal(complete.derivedQuality.developmentQuality, null);
    assert.equal(complete.derivedBehavior.playerDevelopmentAbility, null);
  });

  check("missing_scheme_system_evidence_is_explicit", () => {
    assert.equal(noExperience.readiness.schemeSystemEvidenceReady, false);
    assert.ok(
      noExperience.missingEvidence.includes(
        "CANONICAL_SCHEME_SYSTEM_EXPERIENCE_EVIDENCE_REQUIRED"
      )
    );
  });

  check("missing_responsibility_evidence_is_explicit", () => {
    assert.equal(noResponsibility.readiness.responsibilityEvidenceReady, false);
    assert.ok(
      noResponsibility.missingEvidence.includes(
        "CANONICAL_COACH_RESPONSIBILITY_EVIDENCE_REQUIRED"
      )
    );
  });

  check("missing_current_role_is_explicit", () => {
    assert.equal(noRole.readiness.currentRoleEvidenceReady, false);
    assert.ok(
      noRole.missingEvidence.includes(
        "CURRENT_COACH_ROLE_EVIDENCE_REQUIRED"
      )
    );
  });

  check("missing_regime_preserves_fid_evidence_but_not_attribution", () => {
    assert.equal(noRegime.regimeId, null);
    assert.equal(noRegime.readiness.regimeReady, false);
    assert.equal(noRegime.schemeSystemEvidence.length, 1);
    assert.ok(
      noRegime.missingEvidence.includes(
        "CANONICAL_REGIME_ATTRIBUTION_REQUIRED"
      )
    );
  });

  check("invalid_profile_fails_closed", () => {
    assert.equal(
      invalidProfile.status,
      NFL_COACH_INTELLIGENCE_STATUS.UNAVAILABLE
    );
    assert.equal(invalidProfile.coachId, null);
    assert.ok(
      invalidProfile.missingEvidence.includes(
        "VALID_CANONICAL_COACH_PROFILE_REQUIRED"
      )
    );
  });

  check("legacy_coach_scores_and_tendencies_are_unauthorized", () => {
    assert.equal(
      complete.governance.legacyCoachObjectsAreNotCanonicalInputs,
      true
    );
    assert.equal(
      complete.governance.legacyNumericCoachTendenciesUnauthorized,
      true
    );
    assert.equal(
      complete.governance.legacyCoachingTreeInferenceUnauthorized,
      true
    );
  });

  check("position_coaching_does_not_infer_development_success", () => {
    assert.equal(
      complete.governance.positionCoachingIsNotDevelopmentSuccess,
      true
    );
  });

  check("team_results_do_not_infer_individual_coach_quality", () => {
    assert.equal(
      complete.governance.teamResultsAreNotIndividualCoachQuality,
      true
    );
  });

  check("behavioral_and_quality_inference_remain_unauthorized", () => {
    assert.equal(complete.readiness.behavioralInferenceReady, false);
    assert.equal(complete.readiness.qualityEvaluationReady, false);
    assert.ok(
      Object.values(complete.derivedBehavior).every((value) => value === null)
    );
    assert.ok(
      Object.values(complete.derivedQuality).every((value) => value === null)
    );
  });

  check("no_numeric_coach_score_or_grade", () => {
    assert.equal(complete.governance.numericCoachScoreUnauthorized, true);
    assert.equal(complete.governance.coachGradeUnauthorized, true);
    assert.equal("score" in complete, false);
    assert.equal("grade" in complete, false);
  });

  check("hiring_and_firing_recommendations_remain_unauthorized", () => {
    assert.equal(
      complete.governance.hiringRecommendationUnauthorized,
      true
    );
    assert.equal(
      complete.governance.firingRecommendationUnauthorized,
      true
    );
  });

  check("downstream_decision_domains_remain_unauthorized", () => {
    assert.equal(complete.governance.teamFitUnauthorized, true);
    assert.equal(complete.governance.draftDecisionUnauthorized, true);
    assert.equal(complete.governance.tradeDecisionUnauthorized, true);
    assert.equal(complete.governance.cpuBehaviorUnauthorized, true);
  });

  check("canonical_refs_and_provenance_are_preserved", () => {
    assert.deepEqual(complete.sourceRefs, ["source-1"]);
    assert.deepEqual(complete.evidenceRefs, ["evidence-1"]);
    assert.deepEqual(complete.relationshipRefs, ["relationship-1"]);
    assert.equal(
      complete.provenance.regimeContractVersion,
      "FIE-NFL-REGIME-ATTRIBUTION-1.0.0"
    );
  });

  const passed = checks.filter((item) => item.status === "PASS").length;
  const failed = checks.length - passed;

  return Object.freeze({
    suite: "Canonical NFL Coach Intelligence Foundation",
    version: "FIE-NFL-COACH-INTELLIGENCE-DIAGNOSTICS-1.0.0",
    status: failed === 0 ? "PASS" : "FAIL",
    total: checks.length,
    passed,
    failed,
    checks: Object.freeze(checks),
    architecture: Object.freeze({
      canonicalInput: "FID_COACH_PROFILE",
      regimeInput: "CANONICAL_NFL_REGIME_ATTRIBUTION",
      legacyCoachObjectsCanonical: false,
      legacyNumericCoachTendenciesAuthorized: false,
      coachingTreeInferenceAuthorized: false,
      behavioralInferenceAuthorized: false,
      qualityEvaluationAuthorized: false,
      downstreamDecisionSupportAuthorized: false,
    }),
    samples: Object.freeze({
      complete,
      noExperience,
      noResponsibility,
      noRole,
      noRegime,
      invalidProfile,
    }),
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = runCanonicalNFLCoachIntelligenceDiagnostics();
  console.dir(result, { depth: 8 });
  if (result.failed > 0) process.exitCode = 1;
}

export default runCanonicalNFLCoachIntelligenceDiagnostics;
