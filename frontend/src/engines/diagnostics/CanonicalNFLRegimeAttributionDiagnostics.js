import assert from "node:assert/strict";

import {
  NFL_REGIME_ATTRIBUTION_STATUS,
  validateCanonicalNFLRegimeAttributionResult,
} from "../teamIntelligence/regime/CanonicalNFLRegimeAttributionContract.js";

import {
  evaluateCanonicalNFLRegimeAttribution,
} from "../teamIntelligence/regime/CanonicalNFLRegimeAttributionService.js";

function contextFixture({
  team = "BAL",
  personRef = null,
  effectiveFrom = "2026-01-01",
  organizationResolved = true,
} = {}) {
  return {
    contextVersion: "FIE-NFL-TEAM-CONTEXT-1.0.0",
    team,
    season: 2026,
    asOf: "2026-09-07",
    organization: {
      contextVersion: "FIE-NFL-TEAM-ORGANIZATIONAL-KNOWLEDGE-1.0.0",
      evidenceStatus: organizationResolved ? "AVAILABLE" : "UNAVAILABLE",
      resolver: {
        resolved: organizationResolved,
      },
      provenance: {
        sourceIds: ["official-team-source"],
        sourceTypes: ["OFFICIAL_CLUB"],
      },
      organization: {
        status: organizationResolved ? "AVAILABLE" : "UNAVAILABLE",
        decisionMakers: organizationResolved
          ? [
              {
                role: "GENERAL_MANAGER",
                title: "General Manager",
                displayName: "Example GM",
                personRef,
                authorityScopes: ["DRAFT", "ROSTER"],
                reportsToRole: null,
                effectiveFrom,
                effectiveTo: null,
                sourceId: "official-team-source",
                sourceType: "OFFICIAL_CLUB",
                confidence: 1,
              },
              {
                role: "HEAD_COACH",
                title: "Head Coach",
                displayName: "Example HC",
                personRef: personRef ? `${personRef}-coach` : null,
                authorityScopes: ["COACHING", "SCHEME"],
                reportsToRole: null,
                effectiveFrom,
                effectiveTo: null,
                sourceId: "official-team-source",
                sourceType: "OFFICIAL_CLUB",
                confidence: 1,
              },
            ]
          : [],
      },
    },
  };
}

export function runCanonicalNFLRegimeAttributionDiagnostics() {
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

  const unresolved = evaluateCanonicalNFLRegimeAttribution({
    teamContext: contextFixture(),
  });

  const resolved = evaluateCanonicalNFLRegimeAttribution({
    teamContext: contextFixture({ personRef: "person-profile-gm-1" }),
  });

  const unsupported = evaluateCanonicalNFLRegimeAttribution({
    teamContext: contextFixture({ team: "XXX", organizationResolved: false }),
  });

  check("unresolved_contract_valid", () => {
    assert.equal(validateCanonicalNFLRegimeAttributionResult(unresolved).valid, true);
  });

  check("unresolved_team_is_supported_context_but_partial_attribution", () => {
    assert.equal(unresolved.supported, true);
    assert.equal(unresolved.status, NFL_REGIME_ATTRIBUTION_STATUS.PARTIAL);
  });

  check("unresolved_person_ref_fails_closed", () => {
    assert.equal(unresolved.readiness.identityReady, false);
    assert.equal(unresolved.readiness.attributionReady, false);
    assert.equal(unresolved.regime.regimeId, null);
    assert.ok(unresolved.missingEvidence.includes("CANONICAL_PERSON_REFS_REQUIRED"));
  });

  check("display_name_never_becomes_identity", () => {
    assert.equal(unresolved.regime.resolvedMemberCount, 0);
    assert.equal(unresolved.regime.unresolvedMemberCount, 2);
    assert.equal(unresolved.regime.members[0].displayName, "Example GM");
    assert.equal(unresolved.regime.members[0].personRef, null);
  });

  check("resolved_contract_valid", () => {
    assert.equal(validateCanonicalNFLRegimeAttributionResult(resolved).valid, true);
  });

  check("resolved_person_refs_enable_identity_readiness", () => {
    assert.equal(resolved.readiness.identityReady, true);
    assert.equal(resolved.regime.resolvedMemberCount, 2);
    assert.equal(resolved.regime.unresolvedMemberCount, 0);
  });

  check("resolved_temporal_evidence_enables_regime", () => {
    assert.equal(resolved.readiness.temporalReady, true);
    assert.equal(resolved.readiness.attributionReady, true);
    assert.equal(resolved.status, NFL_REGIME_ATTRIBUTION_STATUS.AVAILABLE);
    assert.ok(resolved.regime.regimeId);
  });

  check("regime_id_is_team_time_bounded_not_franchise_tendency", () => {
    assert.equal(resolved.regime.regimeId, "nfl-regime:BAL:2026:2026-01-01");
  });

  check("unknown_team_fails_closed", () => {
    assert.equal(unsupported.supported, false);
    assert.equal(unsupported.status, NFL_REGIME_ATTRIBUTION_STATUS.UNAVAILABLE);
    assert.equal(unsupported.regime.regimeId, null);
  });

  check("governance_preserves_fid_fact_ownership", () => {
    assert.equal(resolved.governance.fidOwnsPersonFacts, true);
    assert.equal(resolved.governance.fidOwnsCoachFacts, true);
    assert.equal(resolved.governance.fidOwnsExecutiveFacts, true);
  });

  check("governance_forbids_name_matching", () => {
    assert.equal(resolved.governance.displayNameMatchingUnauthorized, true);
    assert.equal(resolved.governance.unresolvedPersonRefFailsClosed, true);
  });

  check("governance_forbids_franchise_tendency_ownership", () => {
    assert.equal(resolved.governance.franchiseLabelIsNotPermanentTendencyOwner, true);
    assert.equal(resolved.governance.missingHistoryIsNotBehavior, true);
  });

  check("regime_does_not_score_or_infer_behavior", () => {
    assert.equal(resolved.governance.regimeDoesNotScoreDecisionQuality, true);
    assert.equal(resolved.governance.regimeDoesNotInferDraftTendency, true);
    assert.equal(resolved.governance.regimeDoesNotInferTradeTendency, true);
    assert.equal(resolved.governance.regimeDoesNotInferRiskTolerance, true);
  });

  check("downstream_decision_domains_remain_unauthorized", () => {
    assert.equal(resolved.governance.teamFitUnauthorized, true);
    assert.equal(resolved.governance.draftDecisionUnauthorized, true);
    assert.equal(resolved.governance.tradeDecisionUnauthorized, true);
    assert.equal(resolved.governance.cpuBehaviorUnauthorized, true);
  });

  check("provenance_is_preserved_from_team_context", () => {
    assert.equal(resolved.provenance.teamContextVersion, "FIE-NFL-TEAM-CONTEXT-1.0.0");
    assert.deepEqual(resolved.provenance.sourceIds, ["official-team-source"]);
    assert.deepEqual(resolved.provenance.sourceTypes, ["OFFICIAL_CLUB"]);
  });

  const passed = checks.filter((item) => item.status === "PASS").length;
  const failed = checks.length - passed;

  return Object.freeze({
    suite: "Canonical NFL Regime Attribution Foundation",
    version: "FIE-NFL-REGIME-ATTRIBUTION-DIAGNOSTICS-1.0.0",
    status: failed === 0 ? "PASS" : "FAIL",
    total: checks.length,
    passed,
    failed,
    checks: Object.freeze(checks),
    samples: Object.freeze({
      unresolved,
      resolved,
      unsupported,
    }),
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = runCanonicalNFLRegimeAttributionDiagnostics();
  console.dir(result, { depth: 8 });
  if (result.failed > 0) process.exitCode = 1;
}

export default runCanonicalNFLRegimeAttributionDiagnostics;
