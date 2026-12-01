export function createDraftAudioEventLedger() {
  const announced = new Set();

  return {
    claim(eventId) {
      if (!eventId || announced.has(eventId)) return false;
      announced.add(eventId);
      return true;
    },
    reset() {
      announced.clear();
    },
    has(eventId) {
      return announced.has(eventId);
    }
  };
}

export function draftAudioEventId({ draftId, epoch = 0, type, pickId = "none", subjectId = "none" }) {
  return ["draft-audio", draftId ?? "unknown", epoch, type, pickId, subjectId].join(":");
}

