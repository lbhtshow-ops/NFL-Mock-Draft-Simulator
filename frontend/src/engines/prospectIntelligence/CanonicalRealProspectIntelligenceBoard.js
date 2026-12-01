import { listCanonicalApplicationProspects } from "../../data/footballIntelligence/prospectCatalog/CanonicalApplicationProspectSource.js";
import { evaluateCanonicalProspect } from "../playerEvaluation/prospect/CanonicalProspectEvaluationService.js";
import { acquireCanonicalFootballClaimEvidence } from
  "../decisionRecommendation/CanonicalFootballClaimEvidenceAcquisition.js";
import { P27_EXTERNAL_EVIDENCE_RECORDS_20261123 } from
  "../../data/footballIntelligence/prospectCatalog/P27ExternalEvidenceBatch20261123.js";
import { bindCanonicalProspectScoutingEvidence } from
  "../playerEvaluation/prospect/CanonicalProspectScoutingEvidenceBinding.js";

export const CANONICAL_REAL_PROSPECT_INTELLIGENCE_BOARD_VERSION =
  "FIE-G2B-4A-CANONICAL-REAL-PROSPECT-INTELLIGENCE-BOARD-1.0.0";

function buildEvaluationPlayer(entry = {}) {
  return {
    ...entry,
    id: entry.canonicalIdentifier,
    canonicalId: entry.canonicalIdentifier,
    playerId: entry.canonicalIdentifier,
    prospectId: entry.canonicalIdentifier,
    name: entry.identity?.displayName || null,
    player: entry.identity?.displayName || null,
    position: entry.identity?.officialPosition || null,
    displayPosition: entry.identity?.officialPosition || null,
    school: entry.identity?.program?.displayName || null,
  };
}

function unique(values = []) {
  return [...new Set(values.filter(Boolean))];
}

const currentExternalEvidence = acquireCanonicalFootballClaimEvidence({
  observations: P27_EXTERNAL_EVIDENCE_RECORDS_20261123,
  asOf: "2026-11-23T22:00:00.000Z",
  maxAgeHours: 24 * 365,
});

function buildProspectIntelligenceRecord(entry) {
  const player = buildEvaluationPlayer(entry);
  const runtime = evaluateCanonicalProspect({ player, includeDiagnostics: true });
  const model = runtime?.modelResult || null;
  const grade = Number.isFinite(model?.overallGrade) ? model.overallGrade : null;
  const historicalModel=runtime?.historicalCompatibilityModelResult||null;
  const historicalGrade=Number.isFinite(historicalModel?.overallGrade)?historicalModel.overallGrade:null;
  const readiness = runtime?.readiness || "UNAVAILABLE";
  const available = runtime?.available === true && grade !== null;
  const sourceRefs = unique(entry?.sourceRefs || []);
  const evidenceRefs = unique(entry?.evidenceRefs || []);
  const externalClaims = Object.entries(currentExternalEvidence.evidenceByClaim)
    .filter(([claimId]) => claimId.startsWith(`${entry.canonicalIdentifier}::`))
    .flatMap(([, records]) => records);
  const externalSourceRefs = unique(externalClaims.map(record => record.sourceReference));
  const externalEvidenceRefs = unique(externalClaims.map(record => record.recordId));
  const scoutingEvidenceBinding = bindCanonicalProspectScoutingEvidence({
    playerRef: entry.canonicalIdentifier,
    position: runtime?.position || entry.identity?.officialPosition || null,
    evidenceRecords: externalClaims,
  });
  const contributingComponents = Object.entries(model?.components || {})
    .filter(([, component]) => component?.available === true && Number.isFinite(component?.score))
    .map(([key, component]) => Object.freeze({
      key,
      score: component.score,
      confidence: Number.isFinite(component?.confidence) ? component.confidence : 0,
      evidenceLevel: component?.evidenceLevel || null,
      required: component?.required === true,
      critical: component?.critical === true,
    }));

  return Object.freeze({
    contract: "CanonicalRealProspectIntelligenceRecord",
    contractVersion: CANONICAL_REAL_PROSPECT_INTELLIGENCE_BOARD_VERSION,
    canonicalIdentifier: entry.canonicalIdentifier,
    canonicalProspectRef: entry.canonicalProspectRef,
    applicationProspectRef: entry.applicationProspectRef,
    fidProspectRef: entry.fidProspectRef,
    identity: Object.freeze({
      displayName: entry.identity?.displayName || null,
      position: runtime?.position || entry.identity?.officialPosition || null,
      program: entry.identity?.program?.displayName || null,
      draftYear: entry.draftYear || null,
    }),
    evaluation: Object.freeze({
      available,
      grade,
      historicalGrade,
      historicalGradeAvailable: historicalGrade !== null,
      historicalGradeModel: historicalModel?.model||null,
      historicalGradeAuthorizationStatus:"PRESERVED_PRE_GOVERNED_PROJECTION_NOT_CURRENT_CANONICAL_GRADE",
      readiness,
      confidence: Number.isFinite(model?.confidence) ? model.confidence : 0,
      missingEvidence: Object.freeze([...(model?.missingEvidence || [])]),
      model: model?.model || null,
      contributingComponents: Object.freeze(contributingComponents),
      calibrationStatus:
        runtime?.controlledPeAuthorization?.calibrationStatus ||
        runtime?.intelligence?.production?.calibrationStatus ||
        "PROVISIONAL_UNCALIBRATED",
    }),
    evidence: Object.freeze({
      sourceRefs: Object.freeze(unique([...sourceRefs, ...externalSourceRefs])),
      evidenceRefs: Object.freeze(unique([...evidenceRefs, ...externalEvidenceRefs])),
      sourceCount: unique([...sourceRefs, ...externalSourceRefs]).length,
      evidenceCount: unique([...evidenceRefs, ...externalEvidenceRefs]).length,
      externalClaimCount: externalClaims.length,
      officialProfileEvidenceAvailable: externalClaims.some(record => record.repositoryContext?.category === "OFFICIAL_PROFILE"),
      scoutingObservationAvailable: externalClaims.some(record => record.repositoryContext?.category === "SCOUTING"),
      externalClaims: Object.freeze(externalClaims),
      scoutingEvidenceBinding,
    }),
    explainability: Object.freeze({
      strengths: Object.freeze([...(model?.explanation?.strengths || [])]),
      concerns: Object.freeze([...(model?.explanation?.concerns || [])]),
      contextualFactors: Object.freeze([...(model?.explanation?.contextualFactors || [])]),
    }),
    authority: Object.freeze({
      playerEvaluationSource: "CANONICAL_PROSPECT_EVALUATION_SERVICE",
      gradeSource: "FIE_PLAYER_EVALUATION",
      legacyRankUsedForGrade: false,
      legacyGradeUsedForGrade: false,
      manualBoardRankAuthorized: false,
      liveConsumerAuthorized: false,
      incompleteEvidencePreserved: readiness === "PARTIAL",
      externalEvidenceChangesGradeAutomatically: false,
      qualitativeObservationConvertedToNumericScore: false,
    }),
  });
}

export function createCanonicalRealProspectIntelligenceCohort() {
  return Object.freeze(
    listCanonicalApplicationProspects().map(buildProspectIntelligenceRecord)
  );
}

export function createCanonicalRealProspectBigBoard() {
  const cohort = [...createCanonicalRealProspectIntelligenceCohort()];
  cohort.sort((a, b) => {
    const aGrade = Number.isFinite(a?.evaluation?.grade) ? a.evaluation.grade : -Infinity;
    const bGrade = Number.isFinite(b?.evaluation?.grade) ? b.evaluation.grade : -Infinity;
    if (bGrade !== aGrade) return bGrade - aGrade;
    return String(a?.identity?.displayName || "").localeCompare(String(b?.identity?.displayName || ""));
  });

  return Object.freeze(
    cohort.map((record, index) => Object.freeze({
      ...record,
      board: Object.freeze({
        rank: index + 1,
        basis: "FIE_CANONICAL_PLAYER_EVALUATION_GRADE_DESC",
        cohortScope: "GOVERNED_REAL_2027_FIVE_PROSPECT_COHORT",
        provisional: true,
        crossPositionOutcomeCalibrationComplete: false,
        limitations: Object.freeze([
          "Board rank is provisional and reflects the current governed Player Evaluation grade only.",
          "All five evaluations are PARTIAL; missing domains remain material to future ranking movement.",
          "This board does not authorize live Draft Room or CPU decision consumption yet.",
        ]),
      }),
    }))
  );
}

export default Object.freeze({
  createCanonicalRealProspectIntelligenceCohort,
  createCanonicalRealProspectBigBoard,
});
