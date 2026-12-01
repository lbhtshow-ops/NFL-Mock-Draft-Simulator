import { PROSPECT_DRAFT_ELIGIBILITY_STATUS } from "./EligibilityStatuses.js";
import { VERIFICATION_AUTHORITY_TYPE } from "./VerificationAuthority.js";

export const P27_ELIGIBILITY_EXPANSION_VERSION = "P27-ELIGIBILITY-EXPANSION-1.0.0";

const NFL_RULE_URL = "https://operations.nfl.com/calendar-events/nfl-draft/nfl-draft-rules";
const NFL_DATES_URL = "https://operations.nfl.com/calendar-events/nfl-important-dates";

const pending = (applicationProspectRef) => Object.freeze({
  contract: "ProspectDraftEligibilityContract",
  contractVersion: "FIP-PROSPECT-ELIGIBILITY-1.0.0",
  applicationProspectRef,
  draftYear: 2027,
  status: PROSPECT_DRAFT_ELIGIBILITY_STATUS.REVIEW_REQUIRED,
  earliestDraftYear: null,
  highSchoolClassYear: null,
  rule: "NFL_THREE_YEARS_REMOVED_FROM_HIGH_SCHOOL",
  verifiedAt: "2026-09-21",
  disposition: "2027_ELIGIBILITY_REVIEW_PENDING_OFFICIAL_LEAGUE_PROCESS",
  authority: Object.freeze([
    Object.freeze({
      type: VERIFICATION_AUTHORITY_TYPE.NFL_ELIGIBILITY_RULE,
      publisher: "NFL Football Operations",
      url: NFL_RULE_URL,
      supports: "Draft eligibility is separately governed; underclassmen may require league approval for early entry."
    }),
    Object.freeze({
      type: VERIFICATION_AUTHORITY_TYPE.NFL_ELIGIBILITY_RULE,
      publisher: "NFL Football Operations",
      url: NFL_DATES_URL,
      supports: "The 2027 special-eligibility process occurs in January 2027; no early-entry approval is inferred in September 2026."
    }),
  ]),
});

export const P27_ELIGIBILITY_EXPANSION_RECORDS = Object.freeze({
  "app-prospect:2027:jeremiah-smith": pending("app-prospect:2027:jeremiah-smith"),
  "app-prospect:2027:leonard-moore": pending("app-prospect:2027:leonard-moore"),
  "app-prospect:2027:colin-simmons": pending("app-prospect:2027:colin-simmons"),
  "app-prospect:2027:cam-coleman": pending("app-prospect:2027:cam-coleman"),
  "app-prospect:2027:arch-manning": pending("app-prospect:2027:arch-manning"),
  "app-prospect:2027:dante-moore": pending("app-prospect:2027:dante-moore"),
  "app-prospect:2027:david-stone": pending("app-prospect:2027:david-stone"),
  "app-prospect:2027:jadan-baugh": pending("app-prospect:2027:jadan-baugh"),

  "app-prospect:2027:brendan-sorsby": Object.freeze({
    contract: "ProspectDraftEligibilityContract",
    contractVersion: "FIP-PROSPECT-ELIGIBILITY-1.0.0",
    applicationProspectRef: "app-prospect:2027:brendan-sorsby",
    draftYear: 2027,
    status: PROSPECT_DRAFT_ELIGIBILITY_STATUS.ELIGIBLE,
    earliestDraftYear: 2027,
    highSchoolClassYear: null,
    rule: "NFL_DIRECT_2027_DRAFT_ELIGIBILITY_RULING",
    verifiedAt: "2026-09-21",
    disposition: "NFL_CONFIRMED_DRAFT_ELIGIBLE_FOR_2027",
    authority: Object.freeze([
      Object.freeze({
        type: VERIFICATION_AUTHORITY_TYPE.NFL_ELIGIBILITY_RULE,
        publisher: "NFL.com / NFL Network",
        url: "https://www.nfl.com/news/nfl-network-qb-brendan-sorsby-will-sit-out-2026-be-eligible-for-2027-nfl-draft",
        supports: "NFL reporting states Brendan Sorsby will be considered Draft-Eligible for the 2027 NFL Draft."
      }),
    ]),
  }),
});

export default P27_ELIGIBILITY_EXPANSION_RECORDS;
