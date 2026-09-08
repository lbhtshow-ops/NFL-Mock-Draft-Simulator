import assert from "node:assert/strict";

import {
  createFootballRelationship,
} from "../../data/footballIntelligence/fid/contracts/FootballRelationshipContract.js";

import {
  createCanonicalNFLOrganizationalMemoryResult,
  validateCanonicalNFLOrganizationalMemoryResult,
} from "../teamIntelligence/organizationalMemory/CanonicalNFLOrganizationalMemoryContract.js";

import {
  evaluateCanonicalNFLOrganizationalMemory,
} from "../teamIntelligence/organizationalMemory/CanonicalNFLOrganizationalMemoryService.js";

import {
  projectCanonicalNFLKnowledgeGraph,
} from "../teamIntelligence/organizationalMemory/CanonicalNFLKnowledgeGraphProjection.js";

function relationshipFixture() {
  return createFootballRelationship({
    relationshipId: "relationship-1",
    status: "HISTORICAL",
    category: "EMPLOYMENT",
    relationshipType: "EMPLOYED_BY",
    direction: "DIRECTED",
    source: {
      ref: "person-profile-1",
      refType: "PERSON_PROFILE",
      label: "Example Executive",
    },
    target: {
      ref: "organization-1",
      refType: "ORGANIZATION_PROFILE",
      label: "Example Organization",
    },
    qualifiers: {
      participationStatus: "FORMER",
      organizationRef: "organization-1",
      teamRef: "team-1",
    },
    period: {
      startedAt: "2020-01-01",
      endedAt: "2025-12-31",
      isOpenEnded: false,
    },
    basis: [
      {
        basisId: "basis-1",
        basisType: "OFFICIAL_RECORD",
        ref: "source-1",
        sourceRefs: ["source-1"],
        evidenceArtifactRefs: ["evidence-1"],
      },
    ],
    references: {
      relatedRelationshipRefs: [],
      researchSourceRefs: ["source-1"],
      evidenceArtifactRefs: ["evidence-1"],
      assignmentRefs: ["assignment-1"],
    },
    verification: {
      state: "UNVERIFIED",
      confidence: "HIGH",
    },
    provenance: {
      createdBy: "diagnostics",
      createdAt: "2026-09-07",
    },
    versioning: {
      relationshipVersion: 1,
    },
    metadata: {},
  });
}


function historicalPersonRelationshipFixture() {
  return createFootballRelationship({
    relationshipId: "relationship-historical-person-1",
    status: "HISTORICAL",
    category: "EMPLOYMENT",
    relationshipType: "EMPLOYED_BY",
    direction: "DIRECTED",
    source: {
      ref: "person-profile-historical-1",
      refType: "PERSON_PROFILE",
      label: "Historical Executive",
    },
    target: {
      ref: "organization-1",
      refType: "ORGANIZATION_PROFILE",
      label: "Example Organization",
    },
    qualifiers: {
      participationStatus: "FORMER",
      organizationRef: "organization-1",
      teamRef: "team-1",
    },
    period: {
      startedAt: "2010-01-01",
      endedAt: "2015-12-31",
      isOpenEnded: false,
    },
    basis: [
      {
        basisId: "basis-historical-1",
        basisType: "OFFICIAL_RECORD",
        ref: "source-historical-1",
        sourceRefs: ["source-historical-1"],
      },
    ],
    references: {},
    verification: {
      state: "UNVERIFIED",
      confidence: "HIGH",
    },
    provenance: {
      createdBy: "diagnostics",
      createdAt: "2026-09-07",
    },
    versioning: {
      relationshipVersion: 1,
    },
    metadata: {},
  });
}

function regimeFixture() {
  return {
    contract: "CanonicalNFLRegimeAttributionResult",
    contractVersion: "FIE-NFL-REGIME-ATTRIBUTION-1.0.0",
    team: "BAL",
    season: 2026,
    asOf: "2026-09-07",
    regime: {
      regimeId: "nfl-regime:BAL:2026:2026-01-01",
      organizationRef: "organization-1",
      teamRef: "team-1",
      leadershipPersonRefs: ["person-profile-1", "person-profile-coach-1"],
    },
    readiness: {
      attributionReady: true,
    },
  };
}

function executiveIntelligenceFixture() {
  return {
    contract: "CanonicalNFLExecutiveIntelligenceResult",
    contractVersion: "FIE-NFL-EXECUTIVE-INTELLIGENCE-1.0.0",
    personRef: "person-profile-1",
    sourceRefs: ["source-2"],
    evidenceRefs: ["evidence-2"],
    readiness: {
      canonicalExecutiveProfileReady: true,
    },
  };
}

function coachIntelligenceFixture() {
  return {
    contract: "CanonicalNFLCoachIntelligenceResult",
    contractVersion: "FIE-NFL-COACH-INTELLIGENCE-1.0.0",
    personRef: "person-profile-coach-1",
    sourceRefs: ["source-3"],
    evidenceRefs: ["evidence-3"],
    readiness: {
      canonicalCoachProfileReady: true,
    },
  };
}

function executiveProfileFixture() {
  return {
    personRef: "person-profile-1",
    eventHistory: [
      {
        eventId: "executive-event-1",
        eventType: "APPOINTED",
        title: "Appointed General Manager",
        occurredAt: "2024-01-01",
        organizationRef: "organization-1",
        teamRef: "team-1",
        sourceRefs: ["source-4"],
        evidenceRefs: ["evidence-4"],
        assignmentRefs: ["assignment-2"],
        authorityRefs: [],
        period: {
          startedAt: "2024-01-01",
          endedAt: null,
        },
      },
    ],
    executiveTimeline: [],
    decisionInvolvement: [
      {
        involvementId: "decision-involvement-1",
        involvementType: "DRAFT_SELECTION",
        recordRef: "draft-selection-1",
        declaredRole: "Final authority",
        organizationRef: "organization-1",
        teamRef: "team-1",
        sourceRefs: ["source-5"],
        evidenceRefs: ["evidence-5"],
        period: {
          startedAt: "2025-04-24",
          endedAt: "2025-04-24",
        },
      },
    ],
  };
}

function coachProfileFixture() {
  return {
    personRef: "person-profile-coach-1",
    eventHistory: [
      {
        eventId: "coach-event-1",
        eventType: "HIRED",
        title: "Hired Head Coach",
        occurredAt: "2026-01-10",
        organizationRef: "organization-1",
        teamRef: "team-1",
        sourceRefs: ["source-6"],
        evidenceRefs: ["evidence-6"],
        assignmentRefs: ["assignment-3"],
        period: {
          startedAt: "2026-01-10",
          endedAt: null,
        },
      },
    ],
    coachTimeline: [],
  };
}

export function runCanonicalNFLOrganizationalMemoryDiagnostics() {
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

  const memory = evaluateCanonicalNFLOrganizationalMemory({
    regimeAttribution: regimeFixture(),
    executiveIntelligence: executiveIntelligenceFixture(),
    coachIntelligence: coachIntelligenceFixture(),
    executiveProfile: executiveProfileFixture(),
    coachProfile: coachProfileFixture(),
    relationships: [
      relationshipFixture(),
      historicalPersonRelationshipFixture(),
    ],
  });

  const graph = projectCanonicalNFLKnowledgeGraph(memory);

  const noRelationships = evaluateCanonicalNFLOrganizationalMemory({
    regimeAttribution: regimeFixture(),
    executiveIntelligence: executiveIntelligenceFixture(),
    coachIntelligence: coachIntelligenceFixture(),
    executiveProfile: executiveProfileFixture(),
    coachProfile: coachProfileFixture(),
    relationships: [],
  });

  const noRegime = evaluateCanonicalNFLOrganizationalMemory({
    regimeAttribution: null,
    executiveIntelligence: executiveIntelligenceFixture(),
    coachIntelligence: coachIntelligenceFixture(),
    executiveProfile: executiveProfileFixture(),
    coachProfile: coachProfileFixture(),
    relationships: [relationshipFixture()],
  });

  check("complete_contract_valid", () => {
    assert.equal(validateCanonicalNFLOrganizationalMemoryResult(memory).valid, true);
  });

  check("canonical_relationship_is_preserved", () => {
    assert.equal(memory.relationshipMemory.length, 2);
    assert.equal(memory.relationshipMemory[0].relationshipId, "relationship-1");
    assert.equal(memory.relationshipMemory[0].relationshipType, "EMPLOYED_BY");
  });

  check("relationship_temporal_period_is_preserved", () => {
    assert.equal(memory.relationshipMemory[0].startedAt, "2020-01-01");
    assert.equal(memory.relationshipMemory[0].endedAt, "2025-12-31");
  });

  check("relationship_basis_and_evidence_refs_are_preserved", () => {
    assert.ok(memory.sourceRefs.includes("source-1"));
    assert.ok(memory.evidenceRefs.includes("evidence-1"));
  });

  check("regime_is_preserved_as_temporal_attribution", () => {
    assert.deepEqual(memory.regimeRefs, [
      "nfl-regime:BAL:2026:2026-01-01",
    ]);
    assert.equal(memory.readiness.regimeEvidenceReady, true);
  });

  check("person_refs_exclude_non_person_relationship_endpoints", () => {
    assert.ok(memory.personRefs.includes("person-profile-1"));
    assert.ok(memory.personRefs.includes("person-profile-coach-1"));
    assert.ok(memory.personRefs.includes("person-profile-historical-1"));
    assert.equal(memory.personRefs.includes("organization-1"), false);
  });

  check("regime_member_person_refs_are_distinct_from_historical_person_refs", () => {
    assert.deepEqual(memory.regimeMemberPersonRefs, [
      "person-profile-1",
      "person-profile-coach-1",
    ]);
    assert.equal(
      memory.regimeMemberPersonRefs.includes("person-profile-historical-1"),
      false
    );
  });

  check("executive_events_are_memory_not_behavior", () => {
    assert.equal(memory.executiveEventMemory.length, 1);
    assert.equal(memory.derivedBehavior.draftTendency, null);
  });

  check("coach_events_are_memory_not_quality", () => {
    assert.equal(memory.coachEventMemory.length, 1);
    assert.equal(memory.derivedBehavior.coachInfluence, null);
  });

  check("decision_refs_are_preserved_without_decision_quality", () => {
    assert.equal(memory.decisionReferenceMemory.length, 1);
    assert.equal(memory.decisionReferenceMemory[0].recordRef, "draft-selection-1");
  });

  check("temporal_coverage_is_derived_from_records", () => {
    assert.equal(memory.temporalCoverage.earliestKnownAt, "2010-01-01");
    assert.equal(memory.temporalCoverage.latestKnownAt, "2026-01-10");
    assert.equal(memory.temporalCoverage.openEndedRecordCount, 2);
    assert.equal(memory.temporalCoverage.boundedRecordCount, 3);
    assert.equal(memory.readiness.temporalMemoryReady, true);
  });

  check("legacy_influence_strength_is_unauthorized", () => {
    assert.equal(memory.governance.legacyInfluenceStrengthUnauthorized, true);
    assert.equal(memory.derivedBehavior.executiveInfluence, null);
  });

  check("franchise_tendencies_are_unauthorized", () => {
    assert.equal(memory.governance.legacyFranchiseTendenciesUnauthorized, true);
    assert.equal(memory.derivedBehavior.franchiseIdentityTendency, null);
  });

  check("repeated_events_do_not_automatically_create_tendency", () => {
    assert.equal(memory.governance.repeatedEventIsNotTendencyByDefault, true);
    assert.equal(memory.derivedBehavior.tradeTendency, null);
  });

  check("missing_relationship_evidence_is_explicit", () => {
    assert.equal(
      noRelationships.readiness.canonicalRelationshipEvidenceReady,
      false
    );
    assert.ok(
      noRelationships.missingEvidence.includes(
        "CANONICAL_FOOTBALL_RELATIONSHIP_EVIDENCE_REQUIRED"
      )
    );
  });

  check("missing_regime_is_explicit", () => {
    assert.equal(noRegime.readiness.regimeEvidenceReady, false);
    assert.ok(
      noRegime.missingEvidence.includes(
        "CANONICAL_REGIME_ATTRIBUTION_REQUIRED"
      )
    );
  });

  check("knowledge_graph_is_projection_only", () => {
    assert.equal(graph.governance.projectionOnly, true);
    assert.equal(graph.governance.notSourceOfTruth, true);
    assert.equal(graph.governance.noGraphOwnedFacts, true);
  });

  check("knowledge_graph_projects_canonical_relationship_edge", () => {
    const edge = graph.edges.find(
      (item) =>
        item.relationshipRef === "relationship-1" &&
        item.edgeType === "EMPLOYED_BY"
    );
    assert.ok(edge);
    assert.equal(edge.sourceRef, "person-profile-1");
    assert.equal(edge.targetRef, "organization-1");
  });

  check("knowledge_graph_projects_regime_membership", () => {
    assert.ok(
      graph.edges.some(
        (item) =>
          item.edgeType === "PART_OF_REGIME" &&
          item.sourceRef === "person-profile-1"
      )
    );
  });

  check("knowledge_graph_does_not_project_organization_as_person", () => {
    assert.equal(
      graph.nodes.some(
        (item) =>
          item.nodeType === "PERSON_PROFILE" &&
          item.ref === "organization-1"
      ),
      false
    );
  });

  check("historical_person_is_not_projected_into_current_regime", () => {
    assert.equal(
      graph.edges.some(
        (item) =>
          item.edgeType === "PART_OF_REGIME" &&
          item.sourceRef === "person-profile-historical-1"
      ),
      false
    );
  });

  check("knowledge_graph_projects_decision_reference", () => {
    assert.ok(
      graph.edges.some(
        (item) =>
          item.edgeType === "INVOLVED_IN_DECISION" &&
          item.targetRef === "draft-selection-1"
      )
    );
  });

  check("display_name_identity_resolution_is_unauthorized", () => {
    assert.equal(memory.governance.displayNameMatchingUnauthorized, true);
    assert.equal(graph.governance.noDisplayNameIdentityResolution, true);
  });

  check("behavioral_inference_remains_unauthorized", () => {
    assert.equal(memory.readiness.behavioralInferenceReady, false);
    assert.ok(
      Object.values(memory.derivedBehavior).every((value) => value === null)
    );
    assert.equal(graph.governance.noBehavioralInference, true);
  });

  check("numeric_organization_score_is_unauthorized", () => {
    assert.equal(memory.governance.numericOrganizationScoreUnauthorized, true);
    assert.equal("organizationScore" in memory, false);
  });

  check("downstream_decision_support_remains_unauthorized", () => {
    assert.equal(memory.governance.teamFitUnauthorized, true);
    assert.equal(memory.governance.draftDecisionUnauthorized, true);
    assert.equal(memory.governance.tradeDecisionUnauthorized, true);
    assert.equal(memory.governance.cpuBehaviorUnauthorized, true);
    assert.equal(graph.governance.noDecisionSupport, true);
  });

  const passed = checks.filter((item) => item.status === "PASS").length;
  const failed = checks.length - passed;

  return Object.freeze({
    suite: "Canonical NFL Organizational Memory and Knowledge Graph Foundation",
    version: "FIE-NFL-ORGANIZATIONAL-MEMORY-DIAGNOSTICS-1.0.0",
    status: failed === 0 ? "PASS" : "FAIL",
    total: checks.length,
    passed,
    failed,
    checks: Object.freeze(checks),
    architecture: Object.freeze({
      canonicalRelationshipInput: "FID_FOOTBALL_RELATIONSHIP",
      regimeInput: "CANONICAL_NFL_REGIME_ATTRIBUTION",
      executiveInput: "CANONICAL_NFL_EXECUTIVE_INTELLIGENCE",
      coachInput: "CANONICAL_NFL_COACH_INTELLIGENCE",
      graphProjectionOnly: true,
      graphSourceOfTruth: false,
      legacyInfluenceStrengthAuthorized: false,
      franchiseTendencyInferenceAuthorized: false,
      behavioralInferenceAuthorized: false,
      downstreamDecisionSupportAuthorized: false,
    }),
    samples: Object.freeze({
      memory,
      graph,
      noRelationships,
      noRegime,
    }),
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = runCanonicalNFLOrganizationalMemoryDiagnostics();
  console.dir(result, { depth: 8 });
  if (result.failed > 0) process.exitCode = 1;
}

export default runCanonicalNFLOrganizationalMemoryDiagnostics;
