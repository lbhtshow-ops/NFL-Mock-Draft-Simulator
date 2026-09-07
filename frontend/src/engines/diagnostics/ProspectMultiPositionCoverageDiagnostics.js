import {
  evaluateProspectByPosition,
  listSupportedProspectPositions,
  normalizeProspectPosition,
} from "../playerEvaluation/prospectModels/registry/ProspectModelRegistry.js";
import {
  DATA_STATES,
  EVIDENCE_LEVELS,
  createIntelligenceResult,
  createUnavailableIntelligenceResult,
} from "../contracts/IntelligenceResultContract.js";

export const PROSPECT_MULTI_POSITION_COVERAGE_DIAGNOSTICS_VERSION = "FIE-PROSPECT-MULTI-POSITION-COVERAGE-DIAGNOSTICS-1.0.0";

function source(domain, score, confidence = 0.8) {
  return createIntelligenceResult({
    domain,
    available: true,
    dataState: DATA_STATES.AVAILABLE,
    score,
    confidence,
    evidenceLevel: EVIDENCE_LEVELS.STRONG,
    evidence: [{ type: "DIAGNOSTIC_SYNTHETIC_CANONICAL_SOURCE", domain }],
    missingEvidence: [],
    sources: [`diagnostic:${domain}`],
    frameworkVersion: "diagnostic-1",
    modelVersion: `diagnostic-${domain}-1`,
    dataVersion: "2027",
  });
}

function intelligence(seed = 0) {
  return {
    production: source("production", 78 + seed),
    athleticism: source("athleticism", 82 - seed),
    footballIQ: source("footballIQ", 76 + seed),
    playerTraits: source("playerTraits", 84 - seed),
  };
}

function runCase(name, test) {
  try { test(); return { name, passed: true }; }
  catch (error) { return { name, passed: false, message: error?.message || String(error) }; }
}
function assert(condition, message) { if (!condition) throw new Error(message); }

export function runProspectMultiPositionCoverageDiagnostics() {
  const positions = ["RB", "WR", "TE", "OT", "IOL", "DL", "EDGE", "LB", "CB", "S"];
  const cases = [];

  cases.push(runCase("production-registry-covers-qb-plus-ten-foundation-positions", () => {
    const listing = listSupportedProspectPositions();
    const implemented = listing.filter((entry) => entry.implemented).map((entry) => entry.position);
    assert(JSON.stringify(implemented) === JSON.stringify(["QB", ...positions]), `Unexpected implemented positions: ${implemented.join(",")}`);
  }));

  positions.forEach((position, index) => {
    cases.push(runCase(`${position.toLowerCase()}-foundation-model-produces-governed-grade`, () => {
      const result = evaluateProspectByPosition({
        position,
        playerId: `canonical-prospect:2027:diagnostic-${position.toLowerCase()}`,
        context: { playerId: `canonical-prospect:2027:diagnostic-${position.toLowerCase()}`, position },
        intelligence: intelligence(index % 3),
      });
      assert(result.available, `${position} should be available.`);
      assert(typeof result.overallGrade === "number", `${position} must produce numeric grade.`);
      assert(result.versions?.model?.includes(`${position}-PROSPECT-MODEL`) || result.model?.toUpperCase().includes(position === "IOL" ? "INTERIOR" : position === "OT" ? "OFFENSIVE" : position), `${position} model identity missing.`);
      assert(result.provenance?.contributors?.length > 0, `${position} provenance required.`);
    }));
  });

  cases.push(runCase("specialists-remain-explicitly-unregistered", () => {
    ["K", "P"].forEach((position) => {
      const result = evaluateProspectByPosition({ position, playerId: `diagnostic-${position}`, intelligence: intelligence() });
      assert(!result.available, `${position} must remain unavailable.`);
      assert(result.validation?.errors?.some((entry) => entry.code === "MODEL_NOT_REGISTERED"), `${position} must report MODEL_NOT_REGISTERED.`);
    });
  }));

  cases.push(runCase("ambiguous-legacy-cohort-labels-remain-unforced", () => {
    ["OL", "DE", "DB", "ER"].forEach((position) => {
      const normalized = normalizeProspectPosition(position);
      assert(!normalized.canonicalPosition, `${position} must not silently map to a canonical position.`);
    });
  }));

  cases.push(runCase("missing-domain-evidence-never-fabricates-score", () => {
    const partial = intelligence();
    partial.production = createUnavailableIntelligenceResult({ domain: "production", missingEvidence: ["productionProfile"] });
    partial.playerTraits = createUnavailableIntelligenceResult({ domain: "playerTraits", missingEvidence: ["playerTraitProfile"] });
    const result = evaluateProspectByPosition({ position: "WR", playerId: "canonical-prospect:2027:diagnostic-wr-partial", intelligence: partial });
    assert(!result.available, "WR should fail closed when required production is unavailable.");
    assert(result.overallGrade == null, "Unavailable required evidence must not produce a grade.");
  }));

  const passed = cases.filter((entry) => entry.passed).length;
  return {
    suite: "Prospect Multi-Position Coverage Diagnostics",
    version: PROSPECT_MULTI_POSITION_COVERAGE_DIAGNOSTICS_VERSION,
    status: passed === cases.length ? "PASS" : "FAIL",
    total: cases.length,
    passed,
    failed: cases.length - passed,
    cases,
    coverage: {
      implementedPositions: listSupportedProspectPositions().filter((entry) => entry.implemented).map((entry) => entry.position),
      intentionallyDeferredPositions: ["K", "P"],
      liveCanonicalMappingsAdded: 0,
      preparationAutoPromotion: false,
    },
  };
}

export default { runProspectMultiPositionCoverageDiagnostics };
