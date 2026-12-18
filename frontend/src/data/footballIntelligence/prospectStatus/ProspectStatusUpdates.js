// Prospect draft-status updates (declared, returning to school, withdrawn).
//
// The records live in prospect-status-updates.json, which the weekly prospect-status job
// proposes and the owner approves. Each record carries its sources; a status is applied only
// when it is CONFIRMED (an official source, or two independent outlets).
import { PROSPECT_DRAFT_ELIGIBILITY_STATUS } from "../verification/EligibilityStatuses.js";
import statusFile from "./prospect-status-updates.json" with { type: "json" };

export const PROSPECT_STATUS_UPDATES_VERSION = "FIE-PROSPECT-STATUS-1.0.0";

// Statuses that take a prospect off the Big Board and out of the CPU pool.
export const DRAFT_POOL_EXCLUDED_STATUSES = Object.freeze(new Set([
  PROSPECT_DRAFT_ELIGIBILITY_STATUS.NOT_ELIGIBLE,
  PROSPECT_DRAFT_ELIGIBILITY_STATUS.RETURNING_TO_SCHOOL,
  PROSPECT_DRAFT_ELIGIBILITY_STATUS.WITHDRAWN,
]));

const APPLIED_STATUSES = new Set([
  PROSPECT_DRAFT_ELIGIBILITY_STATUS.RETURNING_TO_SCHOOL,
  PROSPECT_DRAFT_ELIGIBILITY_STATUS.WITHDRAWN,
  PROSPECT_DRAFT_ELIGIBILITY_STATUS.CONFIRMED_DECLARED,
]);

const normalizeName = (value) => String(value || "")
  .toLowerCase()
  .normalize("NFKD")
  .replace(/[̀-ͯ]/g, "")
  .replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, "")
  .replace(/[^a-z0-9]+/g, " ")
  .trim();

const normalizeSchool = (value) => normalizeName(value).replace(/\b(university|of|the|college)\b/g, "").replace(/\s+/g, " ").trim();

function isUsable(record) {
  return record
    && record.confirmation === "CONFIRMED"
    && APPLIED_STATUSES.has(record.status)
    && Array.isArray(record.sources) && record.sources.length > 0
    && typeof record.name === "string" && record.name.trim();
}

export function buildProspectStatusIndex(file = statusFile) {
  const records = (Array.isArray(file?.records) ? file.records : []).filter(isUsable);
  const byRef = new Map();
  const byNameSchool = new Map();
  for (const record of records) {
    const frozen = Object.freeze({ ...record, sources: Object.freeze(record.sources.map((source) => Object.freeze({ ...source }))) });
    if (record.applicationProspectRef) byRef.set(record.applicationProspectRef, frozen);
    byNameSchool.set(`${normalizeName(record.name)}|${normalizeSchool(record.school)}`, frozen);
  }
  return Object.freeze({ byRef, byNameSchool, count: records.length, checkedThrough: file?.checkedThrough || null });
}

const defaultIndex = buildProspectStatusIndex();

export function getProspectStatusUpdate({ applicationProspectRef, name, school } = {}, index = defaultIndex) {
  if (applicationProspectRef && index.byRef.has(applicationProspectRef)) return index.byRef.get(applicationProspectRef);
  if (!name) return null;
  return index.byNameSchool.get(`${normalizeName(name)}|${normalizeSchool(school)}`) || null;
}

export function isExcludedFromDraftPool(status) {
  return DRAFT_POOL_EXCLUDED_STATUSES.has(status);
}

export function getProspectStatusSummary(index = defaultIndex) {
  return Object.freeze({ version: PROSPECT_STATUS_UPDATES_VERSION, confirmedRecords: index.count, checkedThrough: index.checkedThrough });
}
