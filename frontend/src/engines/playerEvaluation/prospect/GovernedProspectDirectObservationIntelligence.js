import { projectCanonicalPlayerDomainEvidence } from "../universal/CanonicalPlayerDomainEvidenceProjection.js";
import { deriveCanonicalPlayerTraitIntelligence } from "../universal/CanonicalPlayerTraitControlledDerivation.js";
import { deriveQBProcessingIntelligence } from "../universal/QBProcessingControlledDerivation.js";
import { getG2B3GDirectObservationEvidence } from "../../../data/footballIntelligence/fid/prospectDatabase/phase2A/sprintG2B_3G/GovernedDirectObservationEvidence2026.js";
import { getP27FIEEDirectObservationEvidence } from "../../../data/footballIntelligence/fid/prospectDatabase/phase2A/p27ScaleUp/P27GovernedDirectObservationEvidence2026.js";
import { getP27FIEECrossPositionEvidence } from "../../../data/footballIntelligence/fid/prospectDatabase/phase2A/p27ScaleUp/P27CrossPositionGovernedEvidence2026.js";
import { getP27EvidenceBatch2 } from "../../../data/footballIntelligence/fid/prospectDatabase/phase2A/p27ScaleUp/P27ScaleEvidenceBatch2_2026.js";
import { getP27OperationalCompositeEvidence } from "../../../data/footballIntelligence/fid/prospectDatabase/phase2A/p27ScaleUp/P27OperationalCompositeEvidence20261123.js";

export const GOVERNED_PROSPECT_DIRECT_OBSERVATION_INTELLIGENCE_VERSION =
  "P27-EVIDENCE-TO-COMPONENT-INTEGRATION-1.3.0";

const SUBJECTS = Object.freeze({
  "app-prospect:2027:dj-lagway": Object.freeze({position:"QB",traits:Object.freeze(["accuracy","decisionMaking","armStrength"]),qbProcessing:true,evidenceSource:"G2B_3G"}),
  "app-prospect:2027:jordan-seaton": Object.freeze({position:"OT",traits:Object.freeze(["passProtection","anchor","footwork","handUsage"]),qbProcessing:false,evidenceSource:"G2B_3G"}),
  "app-prospect:2027:arch-manning": Object.freeze({position:"QB",traits:Object.freeze(["accuracy","decisionMaking","armStrength"]),qbProcessing:true,evidenceSource:"P27_FIEE"}),
  "app-prospect:2027:dante-moore": Object.freeze({position:"QB",traits:Object.freeze(["accuracy","decisionMaking","armStrength"]),qbProcessing:true,evidenceSource:"P27_FIEE"}),
  "app-prospect:2027:leonard-moore": Object.freeze({position:"CB",traits:Object.freeze(["coverage"]),qbProcessing:false,evidenceSource:"P27_XPOS",familyBindings:Object.freeze({coverage:"COVERAGE_TECHNIQUE"})}),
  "app-prospect:2027:david-stone": Object.freeze({position:"DL",traits:Object.freeze(["runDefense"]),qbProcessing:false,evidenceSource:"P27_XPOS",familyBindings:Object.freeze({runDefense:"INTERIOR_RUN_DEFENSE"})}),
  "app-prospect:2027:dylan-stewart": Object.freeze({position:"EDGE",traits:Object.freeze(["explosiveness"]),qbProcessing:false,evidenceSource:"P27_EVB2",familyBindings:Object.freeze({explosiveness:"EDGE_EXPLOSIVE_PASS_RUSH"})}),
  "app-prospect:2027:trevor-goosby": Object.freeze({position:"OT",traits:Object.freeze(["passProtection"]),qbProcessing:false,evidenceSource:"P27_EVB2",familyBindings:Object.freeze({passProtection:"PASS_PROTECTION_RANGE"})}),
  "app-prospect:2027:ellis-robinson-iv": Object.freeze({position:"CB",traits:Object.freeze(["coverage"]),qbProcessing:false,evidenceSource:"P27_EVB2",familyBindings:Object.freeze({coverage:"COVERAGE_TECHNIQUE"})}),
  "app-prospect:2027:a-mauri-washington": Object.freeze({position:"DL",traits:Object.freeze(["runDefense"]),qbProcessing:false,evidenceSource:"P27_EVB2",familyBindings:Object.freeze({runDefense:"INTERIOR_RUN_DEFENSE"})}),
  "app-prospect:2027:kewan-lacy": Object.freeze({position:"RB",traits:Object.freeze(["contactBalance"]),qbProcessing:false,evidenceSource:"P27_EVB2",familyBindings:Object.freeze({contactBalance:"CONTACT_BALANCE_POWER"})}),
  "app-prospect:2027:charlie-becker": Object.freeze({position:"WR",traits:Object.freeze(["routeRunning"]),qbProcessing:false,evidenceSource:"P27_EVB2",familyBindings:Object.freeze({routeRunning:"ROUTE_WINNING_PROFILE"})}),
  "app-prospect:2027:colin-simmons": Object.freeze({position:"EDGE",traits:Object.freeze(["explosiveness","footballIQ"]),qbProcessing:false,evidenceSource:"P27_OPERATIONAL"}),
});

function evidenceFor(subjectRef, cfg) {
  if (cfg?.evidenceSource === "P27_OPERATIONAL") return getP27OperationalCompositeEvidence(subjectRef);
  if (cfg?.evidenceSource === "P27_FIEE") return getP27FIEEDirectObservationEvidence(subjectRef);
  if (cfg?.evidenceSource === "P27_XPOS") return bindEvidenceFamilies(getP27FIEECrossPositionEvidence(subjectRef), cfg);
  if (cfg?.evidenceSource === "P27_EVB2") return bindEvidenceFamilies(getP27EvidenceBatch2(subjectRef), cfg);
  return getG2B3GDirectObservationEvidence(subjectRef);
}

function bindEvidenceFamilies(raw, cfg) {
  const subjectRef = raw.subjectRef;
  const artifacts = [];
  for (const [trait, family] of Object.entries(cfg?.familyBindings || {})) {
    for (const sourceArtifact of raw.artifacts.filter((entry) =>
      entry.targets?.some((target) => target.targetType === "OBSERVATION_FAMILY" && target.targetRef === family)
    )) {
      artifacts.push(Object.freeze({
        ...sourceArtifact,
        targets:Object.freeze([
          ...(sourceArtifact.targets || []),
          Object.freeze({targetType:"TRAIT",targetRef:trait}),
        ]),
        classification:Object.freeze({
          ...(sourceArtifact.classification || {}),
          tags:Object.freeze([...(sourceArtifact.classification?.tags || []), trait]),
        }),
        binding:Object.freeze({
          kind:"GOVERNED_OBSERVATION_FAMILY_TO_REGISTERED_TRAIT",
          sourceObservationFamily:family,
          registeredTrait:trait,
          scoringAuthorizationGranted:false,
          gradeMutationAuthorized:false,
          liveConsumerAuthorized:false,
        }),
      }));
    }
  }
  const ids = new Set(artifacts.map((entry) => entry.evidenceId));
  const signals = artifacts.filter((entry) => ids.has(entry.evidenceId)).map((entry) => Object.freeze({
    evidenceId:entry.evidenceId,
    sourceRef:entry.sourceRefs?.[0] || null,
    role:entry.interpretation?.role,
    polarity:entry.interpretation?.polarity,
    strength:entry.interpretation?.strength,
    confidence:entry.interpretation?.confidence,
    independenceGroup:entry.interpretation?.independenceGroup,
    reviewedSignal:entry.interpretation?.reviewedSignal === true,
  }));
  return Object.freeze({subjectRef,sources:raw.sources,artifacts:Object.freeze(artifacts),signals:Object.freeze(signals)});
}

function signalsForTrait(signals, artifacts, trait) {
  const ids = new Set(
    artifacts
      .filter((entry) => entry.targets.some((target) => target.targetType === "TRAIT" && target.targetRef === trait))
      .map((entry) => entry.evidenceId)
  );
  return signals.filter((signal) => ids.has(signal.evidenceId));
}

function projection({subjectRef,position,trait,evidenceArtifacts,method,version,confidenceMethod}) {
  return projectCanonicalPlayerDomainEvidence({
    domain:"playerTraits", subjectRef, position, targetRefs:[trait], evidenceArtifacts,
    derivationMethod:method, derivationVersion:version, confidenceMethod,
  });
}

export function resolveGovernedProspectDirectObservationIntelligence({subjectRef} = {}) {
  const cfg = SUBJECTS[subjectRef];
  if (!cfg) return Object.freeze({
    version:GOVERNED_PROSPECT_DIRECT_OBSERVATION_INTELLIGENCE_VERSION,
    subjectRef:subjectRef || null, available:false, status:"NO_GOVERNED_DIRECT_OBSERVATION_EVIDENCE",
    traits:Object.freeze({}), liveConsumerAuthorized:false,
  });

  const evidence = evidenceFor(subjectRef, cfg);
  const traits = {};
  for (const trait of cfg.traits) {
    const p = projection({
      subjectRef, position:cfg.position, trait, evidenceArtifacts:evidence.artifacts,
      method:`PLAYER_TRAIT_${cfg.position}_${trait}_DIRECT_OBSERVATION_SYNTHESIS`,
      version:"FIE-CANONICAL-PLAYER-TRAIT-CONTROLLED-DERIVATION-1.0.0",
      confidenceMethod:"FIE-CANONICAL-PLAYER-TRAIT-EVIDENCE-COVERAGE-CONFIDENCE-1.0.0",
    });
    traits[trait] = deriveCanonicalPlayerTraitIntelligence({
      projection:p, evidenceSignals:signalsForTrait(evidence.signals,evidence.artifacts,trait), traitId:trait,
    });
  }

  if (cfg.qbProcessing) {
    const trait = "processing";
    const p = projection({
      subjectRef, position:"QB", trait, evidenceArtifacts:evidence.artifacts,
      method:"QB_PROCESSING_DIRECT_OBSERVATION_SYNTHESIS",
      version:"FIE-QB-PROCESSING-CONTROLLED-DERIVATION-1.0.0",
      confidenceMethod:"FIE-QB-PROCESSING-EVIDENCE-COVERAGE-CONFIDENCE-1.0.0",
    });
    traits.processing = deriveQBProcessingIntelligence({
      projection:p, evidenceSignals:signalsForTrait(evidence.signals,evidence.artifacts,trait),
    });
  }

  const values = Object.values(traits);
  return Object.freeze({
    version:GOVERNED_PROSPECT_DIRECT_OBSERVATION_INTELLIGENCE_VERSION,
    subjectRef, position:cfg.position,
    available:values.some((result) => result?.available === true),
    status:"PROVISIONAL_UNCALIBRATED_DIRECT_OBSERVATION_INTELLIGENCE",
    evidenceSource:cfg.evidenceSource,
    evidenceSourceCount:evidence.sources.length,
    evidenceArtifactCount:evidence.artifacts.length,
    traits:Object.freeze(traits),
    policy:Object.freeze({
      liveConsumerAuthorized:false, playerEvaluationScoringAuthorized:false,
      evidenceIsAssetGradesAreOutputs:true, secondaryScoutingRequiresFutureFilmVerification:true,
      familyBindingDoesNotGrantScoringAuthority:true,
    }),
    liveConsumerAuthorized:false,
  });
}
export default Object.freeze({resolveGovernedProspectDirectObservationIntelligence});
