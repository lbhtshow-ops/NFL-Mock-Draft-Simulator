export const CANONICAL_CLAIM_EVIDENCE_ACQUISITION_VERSION =
  "FIE-CANONICAL-CLAIM-EVIDENCE-ACQUISITION-1.0.0-RC1";

const clean = value =>
  typeof value === "string" && value.trim() ? value.trim() : null;
const freeze = value => Object.freeze(value);

function instant(value) {
  const text = clean(value);
  if (!text) return null;
  const time = Date.parse(text);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function httpsUrl(value) {
  const text = clean(value);
  if (!text) return null;
  try {
    const url = new URL(text);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

export function acquireCanonicalFootballClaimEvidence({
  observations = [],
  asOf = new Date().toISOString(),
  maxAgeHours = 24 * 365,
} = {}) {
  if (!Array.isArray(observations)) {
    throw new Error("CLAIM_EVIDENCE_OBSERVATIONS_MUST_BE_AN_ARRAY");
  }
  const asOfTime = Date.parse(asOf);
  if (!Number.isFinite(asOfTime) || !Number.isFinite(maxAgeHours) || maxAgeHours <= 0) {
    throw new Error("INVALID_CLAIM_EVIDENCE_FRESHNESS_POLICY");
  }

  const accepted = [];
  const rejected = [];
  const seenRecordIds = new Set();
  const seenSourceClaims = new Set();

  for (const observation of observations) {
    const recordId = clean(observation?.recordId);
    const sourceId = clean(observation?.sourceId);
    const publisherId = clean(observation?.publisherId);
    const publisherGroup = clean(observation?.publisherGroup);
    const sourceReference = httpsUrl(observation?.sourceReference);
    const claimId = clean(observation?.claimId);
    const publishedAt = instant(observation?.publishedAt);
    const observedAt = instant(observation?.observedAt);
    const acquiredAt = instant(observation?.acquiredAt);
    const reviewedAt = instant(observation?.authentication?.reviewedAt);
    const reviewId = clean(observation?.authentication?.reviewId);
    const stance = observation?.stance;
    const reasons = [];

    if (!recordId || !sourceId || !publisherId || !publisherGroup ||
        !sourceReference || !claimId || (!publishedAt && !observedAt) || !acquiredAt) {
      reasons.push("INCOMPLETE_CANONICAL_EVIDENCE");
    }
    if (!["SUPPORTS", "CONTRADICTS"].includes(stance)) {
      reasons.push("INVALID_EVIDENCE_STANCE");
    }
    if (seenRecordIds.has(recordId)) reasons.push("DUPLICATE_RECORD_ID");
    const sourceClaimKey = `${sourceReference}\u0000${claimId}`;
    if (seenSourceClaims.has(sourceClaimKey)) reasons.push("DUPLICATE_SOURCE_CLAIM");
    if (publishedAt && Date.parse(publishedAt) > asOfTime) reasons.push("FUTURE_PUBLICATION_TIMESTAMP");
    if (observedAt && Date.parse(observedAt) > asOfTime) reasons.push("FUTURE_OBSERVATION_TIMESTAMP");
    if (acquiredAt && Date.parse(acquiredAt) > asOfTime) reasons.push("FUTURE_ACQUISITION_TIMESTAMP");

    const freshnessTime = publishedAt || observedAt;
    const ageHours = freshnessTime
      ? Math.max(0, (asOfTime - Date.parse(freshnessTime)) / 3_600_000)
      : null;
    if (ageHours !== null && ageHours > maxAgeHours) reasons.push("STALE_EVIDENCE");

    const sourceIdentityAuthenticated =
      observation?.authentication?.sourceIdentityVerified === true;
    const publisherIdentityAuthenticated =
      observation?.authentication?.publisherIdentityVerified === true;
    if (!sourceIdentityAuthenticated || !publisherIdentityAuthenticated ||
        !reviewId || !reviewedAt) {
      reasons.push("AUTHENTICATED_REVIEW_REQUIRED");
    }

    if (recordId) seenRecordIds.add(recordId);
    if (sourceReference && claimId) seenSourceClaims.add(sourceClaimKey);

    const normalized = freeze({
      recordId, sourceId, publisherId, publisherGroup, sourceReference,
      claimId, stance, publishedAt, observedAt, acquiredAt, ageHours,
      timestampBasis: publishedAt ? "PUBLISHED_AT" : "OBSERVED_AT_LIVE_SOURCE",
      freshnessState: reasons.includes("STALE_EVIDENCE") ? "STALE" : "CURRENT",
      authentication: freeze({
        sourceIdentityAuthenticated,
        publisherIdentityAuthenticated,
        reviewId,
        reviewedAt,
      }),
      repositoryContext: observation?.repositoryContext
        ? freeze(structuredClone(observation.repositoryContext))
        : null,
    });

    if (reasons.length) {
      rejected.push(freeze({ recordId, reasons: freeze([...new Set(reasons)]), observation: normalized }));
    } else {
      accepted.push(normalized);
    }
  }

  const byClaim = {};
  for (const record of accepted) {
    (byClaim[record.claimId] ??= []).push(record);
  }
  for (const claimId of Object.keys(byClaim)) byClaim[claimId] = freeze(byClaim[claimId]);

  return freeze({
    contract: "CanonicalFootballClaimEvidenceAcquisitionResult",
    version: CANONICAL_CLAIM_EVIDENCE_ACQUISITION_VERSION,
    asOf: new Date(asOfTime).toISOString(),
    maxAgeHours,
    accepted: freeze(accepted),
    rejected: freeze(rejected),
    evidenceByClaim: freeze(byClaim),
    summary: freeze({
      observationCount: observations.length,
      acceptedCount: accepted.length,
      rejectedCount: rejected.length,
      claimCount: Object.keys(byClaim).length,
    }),
    governance: freeze({
      incrementalInputSupported: true,
      duplicateSourceClaimsRejected: true,
      freshnessEnforced: true,
      authenticatedReviewRequired: true,
      missingInformationRemainsUnknown: true,
      recommendationAuthorized: false,
      cpuSelectionAuthorized: false,
      productionScheduleActivated: false,
    }),
  });
}

export function acquireReviewedResearchRepositoryClaims({
  researchSource,
  recordedObservations = [],
  evidenceArtifact,
  evidenceReviewState,
  populationLinks = [],
  populationLinkageAssessments = [],
  asOf = new Date().toISOString(),
  maxAgeHours = 24 * 365,
} = {}) {
  const sourceApproved =
    researchSource?.contract === "ResearchSource" &&
    researchSource?.status === "APPROVED" &&
    researchSource?.validation?.valid === true;
  const artifactApproved =
    evidenceArtifact?.contract === "EvidenceArtifact" &&
    evidenceArtifact?.state === "ACTIVE" &&
    ["VERIFIED", "VERIFIED_WITH_LIMITATIONS"].includes(
      evidenceArtifact?.verification?.state,
    );
  const reviewApproved =
    evidenceReviewState?.state === "VERIFIED" &&
    evidenceReviewState?.reviewerAuthorized === true &&
    Boolean(clean(evidenceReviewState?.reviewerRef)) &&
    Boolean(instant(evidenceReviewState?.reviewedAt));

  const assessmentByLink = new Map(
    populationLinkageAssessments.map(entry => [
      entry?.result?.linkRef,
      entry?.result,
    ]),
  );
  const observationsById = new Map(
    recordedObservations.map(entry => [entry?.observationId, entry]),
  );
  const sourceReference = researchSource?.access?.location;
  const publisherGroup = clean(researchSource?.independenceGroup) ||
    clean(researchSource?.sourceId);
  const observations = [];

  for (const link of populationLinks) {
    const assessment = assessmentByLink.get(link?.linkId);
    const linkApproved =
      link?.populationUseDecision === "APPROVE" &&
      link?.reviewer?.authorized === true &&
      assessment?.approvedForPopulationUse === true &&
      assessment?.countsTowardPopulationCoverage === true;
    if (!sourceApproved || !artifactApproved || !reviewApproved || !linkApproved) {
      continue;
    }

    const linkedObservations = (link.recordedObservationRefs ?? [])
      .map(ref => observationsById.get(ref))
      .filter(observation => observation &&
        ["VERIFIED", "VERIFIED_WITH_LIMITATIONS"].includes(
          observation?.verification?.state,
        ));
    if (linkedObservations.length !== (link.recordedObservationRefs ?? []).length ||
        linkedObservations.length === 0) {
      continue;
    }
    const publishedAt = linkedObservations
      .map(observation =>
        observation?.record?.effectiveAt ||
        observation?.temporal?.occurredAt ||
        researchSource?.provenance?.createdAt ||
        researchSource?.review?.lastReviewedAt)
      .filter(Boolean)
      .sort()[0];
    const acquiredAt = linkedObservations
      .map(observation =>
        observation?.provenance?.recordedAt ||
        evidenceArtifact?.provenance?.createdAt ||
        evidenceReviewState.reviewedAt)
      .filter(Boolean)
      .sort()
      .at(-1);
    observations.push({
        recordId: link.linkId,
        sourceId: researchSource.sourceId,
        publisherId: researchSource.sourceId,
        publisherGroup,
        sourceReference,
        claimId: `${link.subjectRef}::${link.populationEvidenceCategory}`,
        stance: "SUPPORTS",
        publishedAt,
        acquiredAt,
        authentication: {
          sourceIdentityVerified: true,
          publisherIdentityVerified: true,
          reviewId: link.linkId,
          reviewedAt: link.reviewer.reviewedAt,
        },
        repositoryContext: {
          subjectRef: link.subjectRef,
          cycleRef: link.cycleRef,
          category: link.populationEvidenceCategory,
          observationRefs: Object.freeze(linkedObservations.map(item => item.observationId)),
          evidenceArtifactRef: evidenceArtifact.evidenceId,
          values: Object.freeze(linkedObservations.map(item => Object.freeze({
            field: item?.record?.field ?? null,
            value: item?.record?.value ?? item?.record?.valueText ?? null,
          }))),
          limitations: Object.freeze([
            ...linkedObservations.flatMap(item => item?.verification?.limitations ?? []),
            ...(evidenceArtifact?.assessment?.limitations ?? []),
          ]),
        },
      });
  }

  const acquisition = acquireCanonicalFootballClaimEvidence({
    observations,
    asOf,
    maxAgeHours,
  });
  return freeze({
    ...acquisition,
    contract: "ReviewedResearchRepositoryClaimAcquisitionResult",
    repositoryProjection: freeze({
      sourceRef: researchSource?.sourceId ?? null,
      artifactRef: evidenceArtifact?.evidenceId ?? null,
      sourceApproved,
      artifactApproved,
      reviewApproved,
      approvedPopulationLinkCount: populationLinks.filter(link =>
        assessmentByLink.get(link?.linkId)?.approvedForPopulationUse === true
      ).length,
      forcedCyclePromotionPerformed: false,
      prospectModelMutationPerformed: false,
      teamModelMutationPerformed: false,
    }),
  });
}

