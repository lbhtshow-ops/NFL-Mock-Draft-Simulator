"""BETA-06F-E: designated scouting contributor self-service workflow.

Builds on the P34 contributor schema and admin flow. Adds:
  * admin designation of an LBHT account as a contributor (and revocation);
  * contributor-only endpoints to create, edit, view revisions of, submit and retract
    their OWN reports;
  * admin rejection of submitted reports (publication stays admin-only).

Authorization is enforced here, server-side:
  * a contributor is the ACTIVE ScoutingContributor (in an ACTIVE organization) whose
    `account_user_id` equals the verified LBHT user id;
  * attribution (organization_id / contributor_id) always comes from that designation,
    never from the request body;
  * contributors may edit only DRAFT or REJECTED reports they own, may never publish,
    and cannot change designations or permissions.
Contributor grades stay in the report (with their own scale) and never feed LBHT
grades, FIE evaluation or CPU decisions.

Requires `scouting_contributors.account_user_id` (migration f1a7c3d9e2b4, written
but NOT applied; activation is owned by BETA-07A).
"""

import json
import os
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from . import models
from .application_inventory_2027 import runtime_inventory_rows
from .promotion_authorization import current_lbht_member, require_content_administrator

router = APIRouter()

CONTRIBUTOR_EDITABLE = {"DRAFT", "REJECTED"}
# BETA-10: a report must contain these sections before it can be sent for review.
CONTRIBUTOR_REQUIRED_SECTIONS = ("overview", "strengths", "development_areas")
_AUTHORIZED_PROSPECT_REFS = None


def _authorized_prospect_refs():
    """BETA-10: contributors may report only on prospects in the governed LBHT inventory."""
    global _AUTHORIZED_PROSPECT_REFS
    if _AUTHORIZED_PROSPECT_REFS is None:
        # BETA-11: duplicate base-source rows are not offered (reports go on the primary row).
        from .prospect_draftability import DUPLICATE_IDENTITY_APPLICATION_REFS
        _AUTHORIZED_PROSPECT_REFS = frozenset(
            row["application_prospect_ref"] for row in runtime_inventory_rows()
            if row["application_prospect_ref"] not in DUPLICATE_IDENTITY_APPLICATION_REFS
        )
    return _AUTHORIZED_PROSPECT_REFS


class ContributorDesignationWrite(BaseModel):
    account_user_id: str


class ContributorSelfReportWrite(BaseModel):
    application_prospect_ref: str
    title: str
    report_type: str = "FULL_REPORT"
    sections: dict = {}
    grade_value: Optional[str] = None
    grade_scale: Optional[str] = None
    observation_date: Optional[datetime] = None
    film_context: str = ""
    references: list[str] = []
    video_url: Optional[str] = None
    publication_permission: bool = False
    change_summary: str = ""


class ReviewDecisionWrite(BaseModel):
    note: str = ""


def get_db():
    # Delegate to the application's session dependency (defined in backend.main).
    yield from _helpers().get_db()


def _helpers():
    # Shared validation/serialization lives in backend.main (P34). Imported lazily to
    # avoid a circular import at startup.
    from .. import main
    return main


def require_designated_contributor(identity=Depends(current_lbht_member), db: Session = Depends(get_db)):
    contributor = (
        db.query(models.ScoutingContributor)
        .filter(models.ScoutingContributor.account_user_id == identity.user_id, models.ScoutingContributor.status == "ACTIVE")
        .first()
    )
    if contributor is None:
        raise HTTPException(status_code=403, detail="Scouting contributor designation required")
    organization = (
        db.query(models.ScoutingContributorOrganization)
        .filter(models.ScoutingContributorOrganization.id == contributor.organization_id, models.ScoutingContributorOrganization.status == "ACTIVE")
        .first()
    )
    if organization is None:
        raise HTTPException(status_code=403, detail="Contributor organization is not active")
    return identity, contributor, organization


def _owned_report(db, report_id, contributor):
    row = db.query(models.ContributorScoutingReport).filter(models.ContributorScoutingReport.id == report_id).first()
    # Same response for missing and not-owned, so report ids of others are not revealed.
    if row is None or row.contributor_id != contributor.id:
        raise HTTPException(status_code=404, detail="Scouting report not found")
    return row


def _validated(payload, contributor):
    main = _helpers()
    if str(payload.application_prospect_ref or "").strip() not in _authorized_prospect_refs():
        raise HTTPException(status_code=422, detail="Choose a prospect from the LBHT prospect inventory")
    full = main.schemas.ContributorScoutingReportWrite(
        **payload.model_dump(exclude={"change_summary"}),
        organization_id=contributor.organization_id,
        contributor_id=contributor.id,
        featured=False,  # featuring is an editorial decision
        change_summary=payload.change_summary,
    )
    return main._validated_report_payload(full)


# ---- Signed-in member: own scouting roles (BETA-09A UI integration) -----------------

def _is_content_administrator(user_id: str) -> bool:
    configured = os.environ.get("LBHT_CONTENT_ADMIN_USER_IDS", "").strip() or os.environ.get("LBHT_PROMOTION_ADMIN_USER_IDS", "")
    try:
        return user_id in {str(UUID(value.strip())) for value in configured.split(",") if value.strip()}
    except (ValueError, TypeError):
        return False  # a broken policy grants nothing; admin routes themselves fail closed (503)


@router.get("/me/scouting-roles")
def my_scouting_roles(identity=Depends(current_lbht_member), db: Session = Depends(get_db)):
    """Only the caller's own roles, used to show or hide navigation. Every workspace
    still enforces its permissions server-side; this grants nothing."""
    contributor = (
        db.query(models.ScoutingContributor)
        .filter(models.ScoutingContributor.account_user_id == identity.user_id, models.ScoutingContributor.status == "ACTIVE")
        .first()
    )
    return {"content_administrator": _is_content_administrator(identity.user_id), "contributor": contributor is not None}


# ---- Admin: designation and review ---------------------------------------------------

@router.get("/admin/scouting/contributors/designations")
def contributor_designations(db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    rows = db.query(models.ScoutingContributor).order_by(models.ScoutingContributor.display_name).all()
    return [{"contributor_id": row.id, "organization_id": row.organization_id, "display_name": row.display_name, "status": row.status, "account_user_id": row.account_user_id} for row in rows]


@router.post("/admin/scouting/contributors/{contributor_id}/account")
def designate_contributor_account(contributor_id: int, payload: ContributorDesignationWrite, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    try:
        account = str(UUID(payload.account_user_id.strip()))
    except (ValueError, AttributeError) as exc:
        raise HTTPException(status_code=422, detail="A valid LBHT account id is required") from exc
    contributor = db.query(models.ScoutingContributor).filter(models.ScoutingContributor.id == contributor_id).first()
    if contributor is None:
        raise HTTPException(status_code=404, detail="Contributor not found")
    taken = db.query(models.ScoutingContributor).filter(models.ScoutingContributor.account_user_id == account, models.ScoutingContributor.id != contributor_id).first()
    if taken is not None:
        raise HTTPException(status_code=409, detail="That account is already designated to another contributor")
    contributor.account_user_id = account
    contributor.updated_by = identity.user_id
    _helpers()._audit(db, "CONTRIBUTOR", contributor.id, "DESIGNATE_ACCOUNT", identity.user_id, {"account_user_id": account})
    db.commit()
    return {"contributor_id": contributor.id, "account_user_id": account, "designated": True}


@router.delete("/admin/scouting/contributors/{contributor_id}/account")
def revoke_contributor_account(contributor_id: int, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    contributor = db.query(models.ScoutingContributor).filter(models.ScoutingContributor.id == contributor_id).first()
    if contributor is None:
        raise HTTPException(status_code=404, detail="Contributor not found")
    previous = contributor.account_user_id
    contributor.account_user_id = None
    contributor.updated_by = identity.user_id
    _helpers()._audit(db, "CONTRIBUTOR", contributor.id, "REVOKE_ACCOUNT", identity.user_id, {"account_user_id": previous})
    db.commit()
    return {"contributor_id": contributor.id, "designated": False}


@router.post("/admin/scouting/reports/{report_id}/reject")
def reject_submitted_report(report_id: int, payload: ReviewDecisionWrite, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    main = _helpers()
    row = db.query(models.ContributorScoutingReport).filter(models.ContributorScoutingReport.id == report_id).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Scouting report not found")
    if row.status != "SUBMITTED":
        raise HTTPException(status_code=409, detail="Only submitted reports can be rejected")
    row.status = "REJECTED"
    row.updated_by = identity.user_id
    main._audit(db, "REPORT", row.id, "REJECT", identity.user_id, {"note": main._safe_text(payload.note, "Review note", 2000)})
    db.commit()
    db.refresh(row)
    return main._report_dict(row, db)


# ---- Contributor self-service --------------------------------------------------------

@router.get("/contributor/scouting/me")
def contributor_profile(context=Depends(require_designated_contributor)):
    _, contributor, organization = context
    return {
        "contributor": {"id": contributor.id, "display_name": contributor.display_name, "avatar_url": contributor.avatar_url},
        "organization": {"id": organization.id, "display_name": organization.display_name, "logo_url": organization.logo_url},
    }


@router.get("/contributor/scouting/reports")
def contributor_reports(db: Session = Depends(get_db), context=Depends(require_designated_contributor)):
    _, contributor, _ = context
    rows = (
        db.query(models.ContributorScoutingReport)
        .filter(models.ContributorScoutingReport.contributor_id == contributor.id)
        .order_by(models.ContributorScoutingReport.updated_at.desc())
        .limit(200)
        .all()
    )
    main = _helpers()
    result = []
    for row in rows:
        item = main._report_dict(row, db)
        # BETA-09A: a returned report shows the reviewer's latest note to its author.
        item["review_note"] = _latest_review_note(db, row.id) if row.status == "REJECTED" else None
        result.append(item)
    return result


def _latest_review_note(db, report_id):
    audit = (
        db.query(models.ContributorScoutingAudit)
        .filter(models.ContributorScoutingAudit.entity_type == "REPORT", models.ContributorScoutingAudit.entity_id == report_id, models.ContributorScoutingAudit.action == "REJECT")
        .order_by(models.ContributorScoutingAudit.created_at.desc(), models.ContributorScoutingAudit.id.desc())
        .first()
    )
    if audit is None:
        return None
    try:
        return (json.loads(audit.details_json or "{}").get("note") or None)
    except (TypeError, ValueError):
        return None


@router.post("/contributor/scouting/reports")
def contributor_create_report(payload: ContributorSelfReportWrite, db: Session = Depends(get_db), context=Depends(require_designated_contributor)):
    main = _helpers()
    identity, contributor, _ = context
    data = _validated(payload, contributor)
    row = models.ContributorScoutingReport(**data, status="DRAFT", created_by=identity.user_id, updated_by=identity.user_id)
    db.add(row)
    db.flush()
    db.add(models.ContributorScoutingReportRevision(report_id=row.id, revision_number=1, snapshot_json=json.dumps(data, default=str), change_summary=main._safe_text(payload.change_summary, "Change summary", 500), actor_user_id=identity.user_id))
    main._audit(db, "REPORT", row.id, "CONTRIBUTOR_CREATE_DRAFT", identity.user_id)
    db.commit()
    db.refresh(row)
    return main._report_dict(row, db)


@router.put("/contributor/scouting/reports/{report_id}")
def contributor_edit_report(report_id: int, payload: ContributorSelfReportWrite, db: Session = Depends(get_db), context=Depends(require_designated_contributor)):
    main = _helpers()
    identity, contributor, _ = context
    row = _owned_report(db, report_id, contributor)
    if row.status not in CONTRIBUTOR_EDITABLE:
        raise HTTPException(status_code=409, detail="Only draft or returned reports can be edited")
    data = _validated(payload, contributor)
    for key, value in data.items():
        setattr(row, key, value)
    row.revision_number += 1
    row.updated_by = identity.user_id
    db.add(models.ContributorScoutingReportRevision(report_id=row.id, revision_number=row.revision_number, snapshot_json=json.dumps(data, default=str), change_summary=main._safe_text(payload.change_summary, "Change summary", 500), actor_user_id=identity.user_id))
    main._audit(db, "REPORT", row.id, "CONTRIBUTOR_REVISE", identity.user_id, {"revision": row.revision_number})
    db.commit()
    db.refresh(row)
    return main._report_dict(row, db)


@router.get("/contributor/scouting/reports/{report_id}/revisions")
def contributor_report_revisions(report_id: int, db: Session = Depends(get_db), context=Depends(require_designated_contributor)):
    _, contributor, _ = context
    row = _owned_report(db, report_id, contributor)
    revisions = (
        db.query(models.ContributorScoutingReportRevision)
        .filter(models.ContributorScoutingReportRevision.report_id == row.id)
        .order_by(models.ContributorScoutingReportRevision.revision_number.desc())
        .all()
    )
    return [{"revision_number": rev.revision_number, "change_summary": rev.change_summary, "created_at": rev.created_at, "snapshot": json.loads(rev.snapshot_json or "{}")} for rev in revisions]


@router.get("/contributor/scouting/prospects")
def contributor_authorized_prospects(context=Depends(require_designated_contributor)):
    """BETA-10: the prospects a contributor may report on (the governed LBHT inventory)."""
    return sorted(_authorized_prospect_refs())


@router.post("/contributor/scouting/reports/{report_id}/{action}")
def contributor_transition_report(report_id: int, action: str, db: Session = Depends(get_db), context=Depends(require_designated_contributor)):
    main = _helpers()
    identity, contributor, _ = context
    row = _owned_report(db, report_id, contributor)
    if action == "submit":
        if row.status not in CONTRIBUTOR_EDITABLE:
            raise HTTPException(status_code=409, detail="Only draft or returned reports can be submitted")
        sections = json.loads(row.sections_json or "{}")
        missing = [key for key in CONTRIBUTOR_REQUIRED_SECTIONS if not str(sections.get(key) or "").strip()]
        if missing:
            raise HTTPException(status_code=422, detail="Complete the required sections before submitting: " + ", ".join(key.replace("_", " ") for key in missing))
        row.status = "SUBMITTED"
    elif action == "retract":
        if row.status != "SUBMITTED":
            raise HTTPException(status_code=409, detail="Only reports awaiting review can be retracted")
        row.status = "DRAFT"
    elif action == "withdraw":
        # BETA-10: an author may take their own published report out of public view.
        # Linked evidence becomes unavailable exactly as with an editorial withdrawal.
        if row.status != "PUBLISHED":
            raise HTTPException(status_code=409, detail="Only published reports can be withdrawn")
        row.status = "UNPUBLISHED"
        for evidence in db.query(models.ContributorEvidenceSubmission).filter(models.ContributorEvidenceSubmission.report_id == row.id).all():
            evidence.evidence_state = "UNAVAILABLE_REPORT_WITHDRAWN"
            evidence.evaluation_authorized = False
            evidence.withdrawn_at = datetime.now(timezone.utc)
            evidence.updated_by = identity.user_id
    else:
        # publish/unpublish/archive/feature are editorial actions, never available here
        raise HTTPException(status_code=403, detail="Action is not available to contributors")
    row.updated_by = identity.user_id
    main._audit(db, "REPORT", row.id, f"CONTRIBUTOR_{action.upper()}", identity.user_id)
    db.commit()
    db.refresh(row)
    return main._report_dict(row, db)
