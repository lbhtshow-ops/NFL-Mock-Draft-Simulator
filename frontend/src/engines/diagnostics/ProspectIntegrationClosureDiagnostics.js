import { getProspectIntegrationClosureAssessment } from "../../data/footballIntelligence/prospectIntegration/ProspectIntegrationClosureAssessment.js";
import { getCanonicalApplicationProspectSourceDiagnostics } from "../../data/footballIntelligence/prospectCatalog/CanonicalApplicationProspectSource.js";
import { listSupportedProspectPositions } from "../playerEvaluation/prospectModels/registry/ProspectModelRegistry.js";

export const PROSPECT_INTEGRATION_CLOSURE_DIAGNOSTICS_VERSION = "FIE-PROSPECT-INTEGRATION-CLOSURE-DIAGNOSTICS-1.0.0";
const assert = (condition, message) => { if (!condition) throw new Error(message); };
function test(name, fn) { try { fn(); return { name, passed: true }; } catch (error) { return { name, passed: false, message: error?.message || String(error) }; } }

export function runProspectIntegrationClosureDiagnostics() {
  const assessment = getProspectIntegrationClosureAssessment();
  const bySlug = new Map(assessment.records.map((record) => [record.slug, record]));
  const cases = [
    test("2027-enrichment-cohort-is-fully-assessed", () => assert(assessment.cohortCount === 16, `Expected 16, received ${assessment.cohortCount}`)),
    test("representative-integration-cohort-is-present", () => assert(assessment.representativeCount === 6, `Expected 6, received ${assessment.representativeCount}`)),
    test("representative-records-preserve-source-and-evidence-provenance", () => assert(assessment.representative.every((record) => record.sourceRefCount > 0 && record.evidenceRefCount > 0), "Representative provenance incomplete.")),
    test("qb-candidate-routes-to-implemented-position-family", () => assert(bySlug.get("dj-lagway")?.canonicalPosition === "QB" && bySlug.get("dj-lagway")?.modelImplemented, "QB routing unavailable.")),
    test("receiver-candidate-routes-to-implemented-position-family", () => assert(bySlug.get("jeremiah-smith")?.canonicalPosition === "WR" && bySlug.get("jeremiah-smith")?.modelImplemented, "WR routing unavailable.")),
    test("tackle-candidate-routes-to-implemented-position-family", () => assert(bySlug.get("jordan-seaton")?.canonicalPosition === "OT" && bySlug.get("jordan-seaton")?.modelImplemented, "OT routing unavailable.")),
    test("edge-candidate-routes-to-implemented-position-family", () => assert(bySlug.get("colin-simmons")?.canonicalPosition === "EDGE" && bySlug.get("colin-simmons")?.modelImplemented, "EDGE routing unavailable.")),
    test("linebacker-candidate-routes-to-implemented-position-family", () => assert(bySlug.get("sammy-brown")?.canonicalPosition === "LB" && bySlug.get("sammy-brown")?.modelImplemented, "LB routing unavailable.")),
    test("ambiguous-secondary-position-remains-blocked", () => assert(bySlug.get("kj-bolden")?.canonicalPosition === null && bySlug.get("kj-bolden")?.blockers.includes("AMBIGUOUS_POSITION"), "DB ambiguity was silently collapsed.")),
    test("declaration-unresolved-remains-visible", () => assert(assessment.records.every((record) => record.blockers.includes("DECLARATION_UNRESOLVED")), "Declaration blocker disappeared.")),
    test("canonical-identifier-authority-remains-unbypassed", () => assert(assessment.records.every((record) => record.blockers.includes("CANONICAL_IDENTIFIER_REQUIRED")), "Identifier blocker disappeared.")),
    test("promotion-authority-remains-unbypassed", () => assert(assessment.records.every((record) => record.blockers.includes("PROMOTION_NOT_AUTHORIZED")), "Promotion blocker disappeared.")),
    test("raw-evidence-to-domain-intelligence-gap-is-explicit", () => assert(assessment.records.every((record) => record.blockers.includes("CANONICAL_DOMAIN_INTELLIGENCE_NOT_DERIVED_FROM_RAW_EVIDENCE")), "INT-4 handoff gap is not explicit.")),
    test("live-canonical-registry-remains-fail-closed", () => { const live = getCanonicalApplicationProspectSourceDiagnostics(); assert(live.activeCount === 0 && assessment.liveCanonicalMappings === 0, "Live canonical prospect activation occurred."); }),
    test("multi-position-model-foundation-remains-available", () => assert(listSupportedProspectPositions().filter((entry) => entry.implemented).length === 11, "Expected 11 implemented prospect positions.")),
    test("int3-closure-hands-off-evaluation-derivation-to-int4", () => assert(assessment.closureDecision === "INT3_INFRASTRUCTURE_COMPLETE_HANDOFF_TO_INT4_REQUIRED", "Closure boundary changed.")),
  ];
  const passed = cases.filter((entry) => entry.passed).length;
  return Object.freeze({
    suite: "Prospect Integration Closure Diagnostics",
    version: PROSPECT_INTEGRATION_CLOSURE_DIAGNOSTICS_VERSION,
    status: passed === cases.length ? "PASS" : "FAIL",
    total: cases.length,
    passed,
    failed: cases.length - passed,
    cases,
    closure: {
      cohortCount: assessment.cohortCount,
      representativeCount: assessment.representativeCount,
      liveCanonicalMappings: assessment.liveCanonicalMappings,
      liveActivationAuthorized: assessment.liveActivationAuthorized,
      decision: assessment.closureDecision,
      nextBoundary: assessment.nextBoundary,
    },
  });
}

export default Object.freeze({ runProspectIntegrationClosureDiagnostics });
