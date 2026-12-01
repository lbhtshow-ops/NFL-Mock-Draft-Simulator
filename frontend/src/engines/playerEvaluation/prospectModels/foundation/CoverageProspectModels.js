import { createDomainWeightedProspectModelDescriptor } from "./DomainWeightedProspectModel.js";

const V = "1.0.0";

export const quarterbackProspectModelDescriptor = createDomainWeightedProspectModelDescriptor({
  position: "QB", modelName: "QuarterbackDomainWeightedProspectModel", modelVersion: "QB-PROSPECT-DOMAIN-MODEL-2.0.0", weightVersion: "QB-PROSPECT-DOMAIN-WEIGHTS-2.0.0",
  weights: { playerTraits: 0.4, footballIQ: 0.3, production: 0.2, athleticism: 0.1 }, requiredComponents: ["playerTraits", "footballIQ"], criticalComponents: ["playerTraits", "footballIQ"],
});

export const runningBackProspectModelDescriptor = createDomainWeightedProspectModelDescriptor({
  position: "RB", modelName: "RunningBackProspectModel", modelVersion: `RB-PROSPECT-MODEL-${V}`, weightVersion: "RB-PROSPECT-WEIGHTS-1.0.0",
  weights: { production: 0.38, athleticism: 0.27, playerTraits: 0.2, footballIQ: 0.15 }, requiredComponents: ["production"], criticalComponents: ["production"],
});

export const wideReceiverProspectModelDescriptor = createDomainWeightedProspectModelDescriptor({
  position: "WR", modelName: "WideReceiverProspectModel", modelVersion: `WR-PROSPECT-MODEL-${V}`, weightVersion: "WR-PROSPECT-WEIGHTS-1.0.0",
  weights: { production: 0.35, playerTraits: 0.3, athleticism: 0.22, footballIQ: 0.13 }, requiredComponents: ["production"], criticalComponents: ["production"],
});

export const tightEndProspectModelDescriptor = createDomainWeightedProspectModelDescriptor({
  position: "TE", modelName: "TightEndProspectModel", modelVersion: `TE-PROSPECT-MODEL-${V}`, weightVersion: "TE-PROSPECT-WEIGHTS-1.0.0",
  weights: { playerTraits: 0.3, production: 0.25, athleticism: 0.25, footballIQ: 0.2 }, requiredComponents: ["playerTraits"], criticalComponents: ["playerTraits"],
});

export const offensiveTackleProspectModelDescriptor = createDomainWeightedProspectModelDescriptor({
  position: "OT", modelName: "OffensiveTackleProspectModel", modelVersion: `OT-PROSPECT-MODEL-${V}`, weightVersion: "OT-PROSPECT-WEIGHTS-1.0.0",
  weights: { playerTraits: 0.4, athleticism: 0.3, footballIQ: 0.2, production: 0.1 }, requiredComponents: ["playerTraits"], criticalComponents: ["playerTraits"],
});

export const interiorOffensiveLineProspectModelDescriptor = createDomainWeightedProspectModelDescriptor({
  position: "IOL", modelName: "InteriorOffensiveLineProspectModel", modelVersion: `IOL-PROSPECT-MODEL-${V}`, weightVersion: "IOL-PROSPECT-WEIGHTS-1.0.0",
  weights: { playerTraits: 0.42, footballIQ: 0.25, athleticism: 0.23, production: 0.1 }, requiredComponents: ["playerTraits"], criticalComponents: ["playerTraits"],
});

export const defensiveLineProspectModelDescriptor = createDomainWeightedProspectModelDescriptor({
  position: "DL", modelName: "DefensiveLineProspectModel", modelVersion: `DL-PROSPECT-MODEL-${V}`, weightVersion: "DL-PROSPECT-WEIGHTS-1.0.0",
  weights: { playerTraits: 0.34, production: 0.28, athleticism: 0.25, footballIQ: 0.13 }, requiredComponents: ["playerTraits"], criticalComponents: ["playerTraits"],
});

export const edgeProspectModelDescriptor = createDomainWeightedProspectModelDescriptor({
  position: "EDGE", modelName: "EdgeProspectModel", modelVersion: `EDGE-PROSPECT-MODEL-${V}`, weightVersion: "EDGE-PROSPECT-WEIGHTS-1.0.0",
  weights: { playerTraits: 0.32, production: 0.3, athleticism: 0.28, footballIQ: 0.1 }, requiredComponents: ["production"], criticalComponents: ["production"],
});

export const linebackerProspectModelDescriptor = createDomainWeightedProspectModelDescriptor({
  position: "LB", modelName: "LinebackerProspectModel", modelVersion: `LB-PROSPECT-MODEL-${V}`, weightVersion: "LB-PROSPECT-WEIGHTS-1.0.0",
  weights: { playerTraits: 0.3, production: 0.28, footballIQ: 0.24, athleticism: 0.18 }, requiredComponents: ["production"], criticalComponents: ["production"],
});

export const cornerbackProspectModelDescriptor = createDomainWeightedProspectModelDescriptor({
  position: "CB", modelName: "CornerbackProspectModel", modelVersion: `CB-PROSPECT-MODEL-${V}`, weightVersion: "CB-PROSPECT-WEIGHTS-1.0.0",
  weights: { playerTraits: 0.32, athleticism: 0.28, production: 0.22, footballIQ: 0.18 }, requiredComponents: ["playerTraits"], criticalComponents: ["playerTraits"],
});

export const safetyProspectModelDescriptor = createDomainWeightedProspectModelDescriptor({
  position: "S", modelName: "SafetyProspectModel", modelVersion: `S-PROSPECT-MODEL-${V}`, weightVersion: "S-PROSPECT-WEIGHTS-1.0.0",
  weights: { playerTraits: 0.3, footballIQ: 0.27, production: 0.25, athleticism: 0.18 }, requiredComponents: ["playerTraits"], criticalComponents: ["playerTraits"],
});

export const COVERAGE_PROSPECT_MODEL_DESCRIPTORS = Object.freeze([
  quarterbackProspectModelDescriptor,
  runningBackProspectModelDescriptor,
  wideReceiverProspectModelDescriptor,
  tightEndProspectModelDescriptor,
  offensiveTackleProspectModelDescriptor,
  interiorOffensiveLineProspectModelDescriptor,
  defensiveLineProspectModelDescriptor,
  edgeProspectModelDescriptor,
  linebackerProspectModelDescriptor,
  cornerbackProspectModelDescriptor,
  safetyProspectModelDescriptor,
]);

export default COVERAGE_PROSPECT_MODEL_DESCRIPTORS;
