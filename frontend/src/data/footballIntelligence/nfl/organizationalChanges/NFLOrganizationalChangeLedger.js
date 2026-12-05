// BETA-13 Package A — canonical FIE organizational change ledger.
//
// The 2026 organizational snapshot (verified 2026-09-05) and the official coaching-staff registry
// (verified 2026-09-06) are point-in-time evidence. In-season changes are recorded here, once,
// with effective dates, and applied by both FIE registries (organization and coaching), so every
// MDS surface reads the same current holder. Previous holders are preserved as history: their
// observations are closed with effectiveTo, never deleted.
//
// Scope rules:
// - Only changes verified against dated reporting from reputable outlets or official club/league
//   sources are recorded. Aggregator lists are not used as sole evidence.
// - An interim appointment is recorded as INTERIM. A permanent hire replaces it with a new entry.
// - A staff change never re-infers a scheme. schemeReassessment documents what evidence must be
//   re-reviewed; existing scheme evidence stays in force until new evidence is verified.
//
// Refresh: scripts/fie/runOrganizationalChangeDiscovery.mjs reports staleness and, when given a
// reviewed change file, validates and appends entries. See docs in the BETA-13 readiness report.

export const NFL_ORGANIZATIONAL_CHANGE_LEDGER_VERSION = "FIE-NFL-ORGANIZATIONAL-CHANGE-LEDGER-1.0.0";

// Last league-wide change discovery (head coach, coordinators, play-callers, general manager)
// against dated reporting. Distinct from each fact's own verifiedAt.
export const NFL_ORGANIZATIONAL_LAST_RECONCILED_AT = "2026-12-03";
// Daily discovery is expected; anything older than this is reported as stale.
export const NFL_ORGANIZATIONAL_STALE_AFTER_DAYS = 8;

const entry = (value) => Object.freeze({ ...value, sources: Object.freeze(value.sources.map((s) => Object.freeze(s))) });

export const NFL_ORGANIZATIONAL_CHANGES = Object.freeze([
  entry({
    id: "2026-IND-GM-BALLARD-DEPARTURE",
    team: "IND",
    domain: "FOOTBALL_OPERATIONS",
    role: "GENERAL_MANAGER",
    previousHolder: "Chris Ballard",
    newHolder: "Ed Dodds",
    newTitle: "Assistant General Manager (interim personnel lead)",
    appointment: "INTERIM",
    effectiveFrom: "2026-10-19",
    verifiedAt: "2026-12-03",
    summary: "Colts fired GM Chris Ballard after a 2-4 start. Assistant GM Ed Dodds leads personnel for the rest of the season; coach and staff report to ownership.",
    schemeReassessment: "NOT_APPLICABLE",
    draftDecisionImpact: "Ballard tenure trade prior was already INSUFFICIENT_BEHAVIORAL_EVIDENCE (neutral). No CPU scoring change.",
    sources: [
      { label: "NFL.com — Colts fire GM Chris Ballard after 2-4 start to 2026 season", uri: "https://www.nfl.com/news/colts-fire-gm-chris-ballard", sourceType: "NFL_LEAGUE" },
      { label: "Yahoo Sports — Colts fire general manager", uri: "https://sports.yahoo.com/articles/colts-fire-general-manager-first-134219144.html", sourceType: "PRIMARY_SOURCE" },
    ],
  }),
  entry({
    id: "2026-CAR-DC-EVERO-DEPARTURE",
    team: "CAR",
    domain: "COACHING",
    role: "DEFENSIVE_COORDINATOR",
    previousHolder: "Ejiro Evero",
    newHolder: "Todd Wash",
    newTitle: "Interim Defensive Coordinator (defensive line coach; play-caller)",
    appointment: "INTERIM",
    playCaller: "DEFENSIVE_PLAY_CALLER",
    effectiveFrom: "2026-10-30",
    verifiedAt: "2026-12-03",
    summary: "Panthers fired DC Ejiro Evero (and defensive passing game coordinator Jonathan Cooley) after a 27-19 loss to Green Bay. DL coach Todd Wash is interim DC and play-caller.",
    schemeReassessment: "PENDING_EVIDENCE: interim coordinator; existing Carolina defensive scheme evidence is retained and not re-inferred.",
    draftDecisionImpact: "Coordinator names do not enter CPU selection scoring (position preferences are neutral). Display and provenance only.",
    sources: [
      { label: "Yahoo Sports — Panthers fire defensive coordinator Ejiro Evero", uri: "https://sports.yahoo.com/articles/panthers-fire-defensive-coordinator-ejiro-155437489.html", sourceType: "PRIMARY_SOURCE" },
      { label: "WRAL (AP) — Panthers fire defensive coordinator Ejiro Evero following 27-19 loss to the Packers", uri: "https://www.wral.com/news/ap/91001-panthers-fire-defensive-coordinator-ejiro-evero-following-27-19-loss-to-the-packers/", sourceType: "PRIMARY_SOURCE" },
    ],
    supersededStaff: ["Jonathan Cooley"],
  }),
  entry({
    id: "2026-ARI-DC-RALLIS-DEPARTURE",
    team: "ARI",
    domain: "COACHING",
    role: "DEFENSIVE_COORDINATOR",
    previousHolder: "Nick Rallis",
    newHolder: "Teryl Austin",
    newTitle: "Interim Defensive Coordinator (senior defensive assistant)",
    appointment: "INTERIM",
    effectiveFrom: "2026-11-23",
    verifiedAt: "2026-12-03",
    summary: "Cardinals fired DC Nick Rallis after a 34-7 loss to Kansas City in Week 11. Senior defensive assistant Teryl Austin is interim DC.",
    schemeReassessment: "PENDING_EVIDENCE: interim coordinator; existing Arizona defensive scheme evidence is retained and not re-inferred.",
    draftDecisionImpact: "Display and provenance only.",
    sources: [
      { label: "NFL.com — Cardinals fire DC Nick Rallis midway through fourth season in Arizona", uri: "https://www.nfl.com/news/cardinals-fire-dc-nick-rallis", sourceType: "NFL_LEAGUE" },
      { label: "Yahoo Sports — Cardinals fire defensive coordinator Nick Rallis", uri: "https://sports.yahoo.com/articles/cardinals-fire-defensive-coordinator-nick-203358257.html", sourceType: "PRIMARY_SOURCE" },
    ],
  }),
  entry({
    id: "2026-DEN-OFFENSIVE-PLAY-CALLER",
    team: "DEN",
    domain: "COACHING",
    role: "OFFENSIVE_PLAY_CALLER",
    previousHolder: "Davis Webb",
    newHolder: "Sean Payton",
    newTitle: "Head Coach (offensive play-caller)",
    appointment: "ROLE_CHANGE",
    effectiveFrom: "2026-10-08",
    verifiedAt: "2026-12-03",
    summary: "Sean Payton took play-calling back from OC Davis Webb after a 2-2 start, beginning with the Week 6 game. Webb remains offensive coordinator.",
    schemeReassessment: "NOT_REQUIRED: the head coach who designed the scheme resumed play-calling; OC title unchanged.",
    draftDecisionImpact: "Display and provenance only.",
    sources: [
      { label: "CBS Sports — Sean Payton takes back Broncos play-calling duties from Davis Webb after 2-2 start", uri: "https://www.cbssports.com/nfl/news/sean-payton-broncos-play-calling-duties-davis-webb/", sourceType: "PRIMARY_SOURCE" },
      { label: "ESPN — Broncos OC Davis Webb says 'not ideal' to lose play-calling duties", uri: "https://www.espn.com/nfl/story/_/id/50142757/broncos-oc-davis-webb-says-not-ideal-lose-play-calling-duties", sourceType: "PRIMARY_SOURCE" },
    ],
  }),
]);

// Discovery that found no change is recorded too, so "no change" is distinguishable from "not checked".
export const NFL_ORGANIZATIONAL_DISCOVERY_LOG = Object.freeze([
  Object.freeze({
    runAt: "2026-12-03",
    scope: "League-wide: head coaches, coordinators, play-callers, general managers (in-season 2026)",
    findings: Object.freeze([
      "No NFL head coach fired during the 2026 season as of Week 13 reporting.",
      "Two coordinator firings: CAR (Evero, 2026-10-30) and ARI (Rallis, 2026-11-23).",
      "One general manager firing: IND (Ballard, 2026-10-19).",
      "Play-calling change: DEN (Payton from Webb, 2026-10-08). LAC: McDaniel moved to the booth and kept play-calling (no role change).",
      "Rejected as stale: a Miami GM departure listed by aggregators is the 2025 event; the snapshot already lists the 2026 GM.",
    ]),
  }),
]);

const byTeam = new Map();
for (const change of NFL_ORGANIZATIONAL_CHANGES) {
  if (!byTeam.has(change.team)) byTeam.set(change.team, []);
  byTeam.get(change.team).push(change);
}

export function getNFLOrganizationalChanges(team) {
  const key = typeof team === "string" ? team.trim().toUpperCase() : "";
  return Object.freeze([...(byTeam.get(key) || [])]);
}

const sameName = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
const nameOf = (observation) => observation?.displayName ?? (typeof observation?.value === "string" ? observation.value : null);

// Closes superseded observations (history preserved) and appends the verified current holder.
// `kind` is "ORGANIZATION" or "COACHING" so each registry receives observations in its own shape.
export function applyNFLOrganizationalChanges(team, observations, kind) {
  const changes = getNFLOrganizationalChanges(team).filter((change) =>
    kind === "COACHING" ? change.domain === "COACHING" : change.domain !== "COACHING" || change.role === "DEFENSIVE_COORDINATOR" || change.role === "OFFENSIVE_COORDINATOR"
  );
  if (!changes.length) return Object.isFrozen(observations) ? observations : Object.freeze([...observations]);
  let result = [...observations];
  for (const change of changes) {
    const primary = change.sources[0];
    const closes = (observation) =>
      (observation.role === change.role || observation.subject === change.role) && sameName(nameOf(observation), change.previousHolder) && !observation.effectiveTo;
    const closesSuperseded = (observation) => (change.supersededStaff || []).some((name) => sameName(nameOf(observation), name)) && !observation.effectiveTo;
    result = result.map((observation) =>
      closes(observation) || closesSuperseded(observation)
        ? Object.freeze({ ...observation, effectiveTo: change.effectiveFrom, supersededBy: change.id })
        : observation
    );
    const base = {
      role: change.role,
      displayName: change.newHolder,
      title: change.newTitle,
      classification: "FACT",
      sourceId: change.id,
      sourceType: primary.sourceType,
      sourceLabel: primary.label,
      sourceUri: primary.uri,
      observedAt: change.verifiedAt,
      verifiedAt: change.verifiedAt,
      effectiveFrom: change.effectiveFrom,
      effectiveTo: null,
      confidence: primary.sourceType === "NFL_LEAGUE" ? 1 : 0.95,
      appointment: change.appointment,
      changeLedgerId: change.id,
      notes: change.summary,
    };
    if (kind === "COACHING") {
      result.push(Object.freeze({ ...base, domain: "COACHING", subject: change.role, value: change.newHolder }));
      if (change.playCaller) {
        result.push(Object.freeze({ ...base, domain: "COACHING", role: change.playCaller, subject: change.playCaller, value: change.newHolder, title: `${change.newTitle}` }));
      }
      result.push(Object.freeze({ ...base, domain: "COACHING", role: "STAFF_CHANGE", subject: "STAFF_CHANGE", displayName: null, value: Object.freeze({ id: change.id, role: change.role, previousHolder: change.previousHolder, newHolder: change.newHolder, appointment: change.appointment, effectiveFrom: change.effectiveFrom, schemeReassessment: change.schemeReassessment }) }));
    } else {
      result.push(Object.freeze({ ...base, domain: change.domain, entityType: "PERSON", authorityScopes: Object.freeze(change.domain === "COACHING" ? ["COACHING", "SCHEME"] : ["FOOTBALL_OPERATIONS", "PERSONNEL", "DRAFT", "ROSTER"]) }));
    }
  }
  return Object.freeze(result);
}

function daysBetween(fromIso, toIso) {
  const from = Date.parse(fromIso);
  const to = Date.parse(toIso);
  return Number.isFinite(from) && Number.isFinite(to) ? Math.floor((to - from) / 86400000) : null;
}

// Freshness report consumed by the FIE monitoring view and the discovery script.
export function getNFLOrganizationalFreshness(now = new Date().toISOString().slice(0, 10)) {
  const age = daysBetween(NFL_ORGANIZATIONAL_LAST_RECONCILED_AT, now);
  return Object.freeze({
    ledgerVersion: NFL_ORGANIZATIONAL_CHANGE_LEDGER_VERSION,
    lastReconciledAt: NFL_ORGANIZATIONAL_LAST_RECONCILED_AT,
    ageDays: age,
    stale: age === null || age > NFL_ORGANIZATIONAL_STALE_AFTER_DAYS,
    changeCount: NFL_ORGANIZATIONAL_CHANGES.length,
    interimAppointments: NFL_ORGANIZATIONAL_CHANGES.filter((c) => c.appointment === "INTERIM").map((c) => `${c.team} ${c.role}: ${c.newHolder}`),
    pendingSchemeReassessments: NFL_ORGANIZATIONAL_CHANGES.filter((c) => /^PENDING/.test(c.schemeReassessment)).map((c) => c.id),
  });
}
