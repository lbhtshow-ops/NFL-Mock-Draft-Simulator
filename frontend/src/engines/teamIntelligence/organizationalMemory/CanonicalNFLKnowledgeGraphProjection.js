const clean = (value) =>
  typeof value === "string" && value.trim() ? value.trim() : null;

const array = (value) => (Array.isArray(value) ? value : []);

function nodeKey(type, ref) {
  return `${type}:${ref}`;
}

function edgeKey(type, sourceRef, targetRef, relationshipRef = "") {
  return `${type}:${sourceRef}:${targetRef}:${relationshipRef}`;
}

export function projectCanonicalNFLKnowledgeGraph(memory = {}) {
  const nodes = new Map();
  const edges = new Map();

  const addNode = (type, ref, attributes = {}) => {
    const cleaned = clean(ref);
    if (!cleaned) return;
    const key = nodeKey(type, cleaned);
    if (!nodes.has(key)) {
      nodes.set(
        key,
        Object.freeze({
          nodeId: key,
          nodeType: type,
          ref: cleaned,
          attributes: Object.freeze({ ...attributes }),
        })
      );
    }
  };

  const addEdge = (
    edgeType,
    sourceRef,
    targetRef,
    relationshipRef = null,
    attributes = {}
  ) => {
    const source = clean(sourceRef);
    const target = clean(targetRef);
    if (!source || !target || source === target) return;

    const key = edgeKey(
      edgeType,
      source,
      target,
      clean(relationshipRef) || ""
    );

    if (!edges.has(key)) {
      edges.set(
        key,
        Object.freeze({
          edgeId: key,
          edgeType,
          sourceRef: source,
          targetRef: target,
          relationshipRef: clean(relationshipRef),
          attributes: Object.freeze({ ...attributes }),
        })
      );
    }
  };

  for (const regimeRef of array(memory.regimeRefs)) {
    addNode("REGIME", regimeRef);
  }

  for (const personRef of array(memory.personRefs)) {
    addNode("PERSON_PROFILE", personRef);
  }

  if (memory.organizationRef) {
    addNode("ORGANIZATION", memory.organizationRef);
  }

  if (memory.teamRef) {
    addNode("TEAM", memory.teamRef);
  }

  for (const relationship of array(memory.relationshipMemory)) {
    addNode(
      relationship.sourceRefType || "SUBJECT",
      relationship.sourceRef
    );
    addNode(
      relationship.targetRefType || "SUBJECT",
      relationship.targetRef
    );

    addEdge(
      relationship.relationshipType || "RELATED_TO",
      relationship.sourceRef,
      relationship.targetRef,
      relationship.relationshipId,
      {
        category: relationship.category,
        direction: relationship.direction,
        status: relationship.status,
        participationStatus: relationship.participationStatus,
        startedAt: relationship.startedAt,
        endedAt: relationship.endedAt,
        effectiveAt: relationship.effectiveAt,
        verificationState: relationship.verificationState,
        verificationConfidence: relationship.verificationConfidence,
      }
    );
  }

  for (const regimeRef of array(memory.regimeRefs)) {
    for (const personRef of array(memory.regimeMemberPersonRefs)) {
      addEdge("PART_OF_REGIME", personRef, regimeRef, null);
    }
  }

  for (const event of [
    ...array(memory.executiveEventMemory),
    ...array(memory.coachEventMemory),
  ]) {
    if (!event.eventId) continue;
    addNode("EVENT", event.eventId, {
      eventType: event.eventType,
      occurredAt: event.occurredAt,
    });

    if (event.personRef) {
      addEdge("PARTICIPATED_IN_EVENT", event.personRef, event.eventId);
    }
  }

  for (const decision of array(memory.decisionReferenceMemory)) {
    if (!decision.recordRef) continue;
    addNode("DECISION_RECORD", decision.recordRef, {
      involvementType: decision.involvementType,
    });

    if (decision.personRef) {
      addEdge(
        "INVOLVED_IN_DECISION",
        decision.personRef,
        decision.recordRef
      );
    }
  }

  return Object.freeze({
    contract: "CanonicalNFLKnowledgeGraphProjection",
    contractVersion: "FIE-NFL-KNOWLEDGE-GRAPH-PROJECTION-1.0.0",
    sourceMemoryContract: clean(memory.contract),
    sourceMemoryContractVersion: clean(memory.contractVersion),
    nodes: Object.freeze([...nodes.values()]),
    edges: Object.freeze([...edges.values()]),
    readiness: Object.freeze({
      sourceMemoryValid:
        memory.contract === "CanonicalNFLOrganizationalMemoryResult",
      canonicalRefsOnly: true,
      projectionReady: memory.readiness?.graphProjectionReady === true,
    }),
    governance: Object.freeze({
      projectionOnly: true,
      notSourceOfTruth: true,
      noGraphOwnedFacts: true,
      noDisplayNameIdentityResolution: true,
      noInfluenceScoring: true,
      noBehavioralInference: true,
      noDecisionSupport: true,
    }),
  });
}

export default Object.freeze({
  projectCanonicalNFLKnowledgeGraph,
});
