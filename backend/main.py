"""
Main entry point for FastAPI application that serves mock draft simulator. Defines API endpoints and sets up database connection and CORS middleware for cross-origin requests.
"""


# Import necessary libraries
from fastapi import FastAPI, Depends, HTTPException, Response
from urllib.parse import urlsplit
from sqlalchemy.orm import Session
from sqlalchemy import or_
from .apps import models, crud, schemas
from .apps.runtime_bootstrap_diagnostics import (
    BOOTSTRAP_IMPLEMENTATION,
    RUNTIME_BUILD_MARKER,
    collect_bootstrap_diagnostics,
)
from .database import CONNECTION_CAPACITY, SessionLocal, engine
from fastapi.middleware.cors import CORSMiddleware
from fastapi.concurrency import run_in_threadpool
import os
import time
import json
import re
from datetime import datetime, timezone
from .apps.promotion_authorization import require_promotion_administrator, require_content_administrator
from .apps.private_beta_authorization import require_private_beta_member
from .apps.draft_access_authorization import draft_owner_for_creation, owned_drafts_query, require_child_access, require_draft_access
from .apps.draft_result_sharing import create_result_share, get_shared_results, revoke_result_shares
from .apps import share_preview
from .apps.draft_evaluation_snapshots import list_snapshots as list_evaluation_snapshots, save_snapshot as save_evaluation_snapshot
from .apps.evaluation_reads import grade_view, request_current_model_grade, require_owner_of_earlier_draft
from .apps.public_read_cache import cached_list, clear as clear_public_lists
from .apps.live_wire_feed import current_live_wire_feed

# Initialize FastAPI application
app = FastAPI()

# V25.7: background grading worker. It always starts but grades only while EVALUATION_SERVER_GRADING=on; on every
# start it resumes any jobs left from before a restart or deployment (they live in PostgreSQL).
from .apps.evaluation_worker import GradingWorker  # noqa: E402
# The worker uses at most one database connection at a time, outside any request; the request gate
# (below) leaves at least two of the 15 for it (LBHT_REQUEST_CONCURRENCY is capped at 13).
_grading_worker = GradingWorker(SessionLocal)


@app.on_event("startup")
def _start_grading_worker():
    _grading_worker.start()
    if os.getenv("RENDER"):  # hosted only: have the news ready before the first visitor asks
        current_live_wire_feed(_live_wire_prospect_index)


@app.on_event("shutdown")
def _stop_grading_worker():
    _grading_worker.stop()

# BETA-06F-E contributor self-service + admin designation/rejection. Registered first so
# /admin/scouting/reports/{id}/reject is not captured by the generic transition route.
from .apps.contributor_workflow import router as contributor_workflow_router
app.include_router(contributor_workflow_router)
# Maintenance RC: contributor media uploads and administrator member search (routes do not overlap).
from .apps.contributor_media import router as contributor_media_router
app.include_router(contributor_media_router)

# Request gate (see apps/request_gate.py): added before CORS so CORS stays the outer layer and a busy answer
# still carries the CORS headers the browser needs to read it.
from .apps.request_gate import RequestGate, configured_limit, configured_wait_seconds
app.add_middleware(
    RequestGate,
    limit=configured_limit(CONNECTION_CAPACITY),
    wait_seconds=configured_wait_seconds(),
)

# Set up CORS middleware to allow requests from frontend application.
# BETA-09A: production sets LBHT_CORS_ORIGINS to the exact frontend origin
# (https://draft.lbhtshow.com). Unset keeps the previous local/legacy defaults.
# Each entry must be an exact HTTPS origin (or a localhost HTTP origin for development).
_DEFAULT_CORS_ORIGINS = ["https://nfl-mock-draft-simulator.netlify.app", "http://localhost:5173", "http://localhost:5174"]


def _configured_cors_origins():
    raw = os.getenv("LBHT_CORS_ORIGINS", "").strip()
    if not raw:
        return _DEFAULT_CORS_ORIGINS
    origins = [value.strip().rstrip("/") for value in raw.split(",") if value.strip()]
    for origin in origins:
        parts = urlsplit(origin)
        local = parts.scheme == "http" and parts.hostname in {"localhost", "127.0.0.1"}
        if not (parts.scheme == "https" or local) or not parts.hostname or parts.path or parts.query or parts.username or "*" in origin:
            raise RuntimeError(f"Invalid LBHT_CORS_ORIGINS entry: {origin}")
    return origins


app.add_middleware(
    CORSMiddleware,
    allow_origins=_configured_cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

# Retrieve database from session
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
# BETA-13: controlled per-prospect delivery of FIE statistical facts (members only; extraction-guarded).
from .apps.prospect_fact_delivery import build_router as build_prospect_fact_router
app.include_router(build_prospect_fact_router(get_db))


# API endpoint for root path
@app.get("/")
def read_root():
    return {"message": "Welcome to the NFL Mock Draft Simulator."}

# API endpoint to check health
@app.get("/health")
@app.head("/health")
def health_check():
    return {
        "status": "healthy",
        "timestamp": time.time(),
        "runtime_build_marker": RUNTIME_BUILD_MARKER,
        "bootstrap_implementation": BOOTSTRAP_IMPLEMENTATION,
    }


@app.get("/beta/access")
def private_beta_access(identity=Depends(require_private_beta_member)):
    return {"authorized": True, "access": "PRIVATE_BETA_TESTER"}


@app.get("/shared-draft-results/{share_token}")
def shared_draft_results(share_token: str, db: Session = Depends(get_db)):
    return get_shared_results(db, share_token)


@app.get("/shared-draft-results/{share_token}/picture.png")
def shared_draft_picture(share_token: str, db: Session = Depends(get_db)):
    return share_preview.picture(db, share_token)


# What social sites read when a shared link is posted; frontend/vercel.json sends only them here.
@app.get("/shared-draft-results/{share_token}/preview")
def shared_draft_preview(share_token: str, db: Session = Depends(get_db)):
    return share_preview.preview_page(db, share_token)


def _live_wire_prospect_index():
    # BETA-13 Package C: stories are linked to prospects only by full name plus school (prospect_news).
    from .apps.prospect_news import build_prospect_index
    db = SessionLocal()
    try:
        return build_prospect_index(crud.annotate_draftability(crud.get_players(db=db, year=2027)))
    except Exception:
        return {}
    finally:
        db.close()


@app.get("/live-wire")
async def live_wire():
    # Answers from memory; the database read and the download run on a background thread.
    return current_live_wire_feed(_live_wire_prospect_index)


@app.get("/runtime/diagnostics/bootstrap")
def runtime_bootstrap_diagnostics(
    year: int = 2027,
    num_rounds: int = 1,
    db: Session = Depends(get_db),
):
    if not 1 <= num_rounds <= 7:
        raise HTTPException(status_code=400, detail="num_rounds must be between 1 and 7")
    return collect_bootstrap_diagnostics(
        db,
        requested_year=year,
        num_rounds=num_rounds,
    )


def _validated_promotion_payload(payload: schemas.LBHTPromotionWrite):
    headline = payload.headline.strip()
    detail = payload.detail.strip()
    if not headline or len(headline) > 180 or len(detail) > 2000:
        raise HTTPException(status_code=422, detail="Promotion content is invalid")
    content_type = payload.content_type.strip().upper()
    if content_type not in {"LBHT", "ADVERTISEMENT"}:
        raise HTTPException(status_code=422, detail="Unsupported promotion content type")
    sponsor_name = payload.sponsor_name.strip() if payload.sponsor_name else None
    if content_type == "ADVERTISEMENT" and (not sponsor_name or len(sponsor_name) > 160):
        raise HTTPException(status_code=422, detail="Advertisements require a valid sponsor name")
    if payload.starts_at and payload.ends_at and payload.ends_at <= payload.starts_at:
        raise HTTPException(status_code=422, detail="Advertisement end date must follow its start date")
    if not 1 <= payload.rotation_weight <= 100:
        raise HTTPException(status_code=422, detail="Rotation weight must be between 1 and 100")
    destination_url = payload.destination_url.strip() if payload.destination_url else None
    logo_url = payload.logo_url.strip() if payload.logo_url else None
    for value, field in ((destination_url, "destination"), (logo_url, "logo")):
        if value:
            parsed = urlsplit(value)
            if parsed.scheme not in {"http", "https"} or not parsed.hostname or parsed.username or parsed.password:
                raise HTTPException(status_code=422, detail=f"Promotion {field} must be a safe HTTP(S) URL")
    return {**payload.model_dump(), "headline": headline, "detail": detail, "content_type": content_type, "sponsor_name": sponsor_name, "destination_url": destination_url, "logo_url": logo_url}


@app.get("/promotions/active", response_model=list[schemas.LBHTPromotionBase])
def active_promotions(db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    return db.query(models.LBHTPromotion).filter(
        models.LBHTPromotion.status == "PUBLISHED",
        models.LBHTPromotion.paused.is_(False),
        models.LBHTPromotion.placement_draft_wire.is_(True),
        or_(models.LBHTPromotion.starts_at.is_(None), models.LBHTPromotion.starts_at <= now),
        or_(models.LBHTPromotion.ends_at.is_(None), models.LBHTPromotion.ends_at > now),
    ).order_by(models.LBHTPromotion.updated_at.desc()).limit(50).all()


@app.get("/admin/promotions", response_model=list[schemas.LBHTPromotionBase])
def admin_promotions(db: Session = Depends(get_db), identity=Depends(require_promotion_administrator)):
    return db.query(models.LBHTPromotion).order_by(models.LBHTPromotion.updated_at.desc()).limit(200).all()


@app.post("/admin/promotions", response_model=schemas.LBHTPromotionBase)
def create_promotion(payload: schemas.LBHTPromotionWrite, db: Session = Depends(get_db), identity=Depends(require_promotion_administrator)):
    row = models.LBHTPromotion(**_validated_promotion_payload(payload), created_by=identity.user_id, updated_by=identity.user_id)
    db.add(row); db.commit(); db.refresh(row)
    return row


@app.put("/admin/promotions/{promotion_id}", response_model=schemas.LBHTPromotionBase)
def edit_promotion(promotion_id: int, payload: schemas.LBHTPromotionWrite, db: Session = Depends(get_db), identity=Depends(require_promotion_administrator)):
    row = db.query(models.LBHTPromotion).filter(models.LBHTPromotion.id == promotion_id).first()
    if row is None: raise HTTPException(status_code=404, detail="Promotion not found")
    for key, value in _validated_promotion_payload(payload).items(): setattr(row, key, value)
    row.updated_by = identity.user_id; db.commit(); db.refresh(row)
    return row


@app.post("/admin/promotions/{promotion_id}/{action}", response_model=schemas.LBHTPromotionBase)
def transition_promotion(promotion_id: int, action: str, db: Session = Depends(get_db), identity=Depends(require_promotion_administrator)):
    statuses = {"publish": "PUBLISHED", "activate": "PUBLISHED", "unpublish": "UNPUBLISHED", "remove": "REMOVED"}
    if action not in {*statuses, "pause"}: raise HTTPException(status_code=422, detail="Unsupported promotion action")
    row = db.query(models.LBHTPromotion).filter(models.LBHTPromotion.id == promotion_id).first()
    if row is None: raise HTTPException(status_code=404, detail="Promotion not found")
    if action == "pause": row.paused = True
    else:
        row.status = statuses[action]
        if action in {"publish", "activate"}: row.paused = False
    row.updated_by = identity.user_id; db.commit(); db.refresh(row)
    return row


_SCOUTING_SECTION_KEYS = {"overview", "strengths", "development_areas", "athletic_observations", "football_iq", "position_traits", "projected_role", "scheme_compatibility"}
_SAFE_TEXT = re.compile(r"^[^<>]*$", re.DOTALL)

def _safe_text(value, field, limit):
    text = str(value or "").strip()
    if len(text) > limit or not _SAFE_TEXT.fullmatch(text):
        raise HTTPException(status_code=422, detail=f"{field} contains unsupported content")
    return text

def _safe_url(value, field, *, youtube_only=False):
    if not value: return None
    url = str(value).strip(); parsed = urlsplit(url)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        raise HTTPException(status_code=422, detail=f"{field} must be a safe HTTPS URL")
    host = parsed.hostname.lower()
    if youtube_only and host not in {"youtube.com", "www.youtube.com", "youtu.be", "www.youtube-nocookie.com"}:
        raise HTTPException(status_code=422, detail="Video provider is not approved")
    return url

def _validated_links(values, field):
    return [_safe_url(value, field) for value in (values or [])][:20]

def _validated_report_payload(payload):
    ref = _safe_text(payload.application_prospect_ref, "Prospect reference", 220)
    if not ref.startswith("app-prospect:"):
        raise HTTPException(status_code=422, detail="A governed application prospect reference is required")
    if set(payload.sections) - _SCOUTING_SECTION_KEYS:
        raise HTTPException(status_code=422, detail="Unsupported scouting report section")
    sections = {key: _safe_text(value, key, 20000) for key, value in payload.sections.items() if value not in (None, "")}
    if payload.grade_value and not payload.grade_scale:
        raise HTTPException(status_code=422, detail="Contributor grades require an explicit grading scale")
    return {"application_prospect_ref": ref, "organization_id": payload.organization_id, "contributor_id": payload.contributor_id, "title": _safe_text(payload.title, "Title", 220), "report_type": _safe_text(payload.report_type, "Report type", 32), "sections_json": json.dumps(sections), "grade_value": _safe_text(payload.grade_value, "Grade", 40) or None, "grade_scale": _safe_text(payload.grade_scale, "Grade scale", 120) or None, "observation_date": payload.observation_date, "film_context": _safe_text(payload.film_context, "Film context", 10000), "references_json": json.dumps(_validated_links(payload.references, "Reference")), "video_url": _safe_url(payload.video_url, "Video", youtube_only=True), "publication_permission": bool(payload.publication_permission), "featured": bool(payload.featured)}

def _audit(db, entity_type, entity_id, action, actor, details=None):
    db.add(models.ContributorScoutingAudit(entity_type=entity_type, entity_id=entity_id, action=action, actor_user_id=actor, details_json=json.dumps(details or {})))

def _report_dict(row, db, *, public=False):
    contributor = db.query(models.ScoutingContributor).filter(models.ScoutingContributor.id == row.contributor_id).first()
    organization = db.query(models.ScoutingContributorOrganization).filter(models.ScoutingContributorOrganization.id == row.organization_id).first()
    result = {"id": row.id, "application_prospect_ref": row.application_prospect_ref, "title": row.title, "report_type": row.report_type, "sections": json.loads(row.sections_json or "{}"), "grade_value": row.grade_value, "grade_scale": row.grade_scale, "observation_date": row.observation_date, "film_context": row.film_context, "references": json.loads(row.references_json or "[]"), "video_url": row.video_url, "featured": row.featured, "status": row.status, "revision_number": row.revision_number, "updated_at": row.updated_at, "contributor": {"id": contributor.id, "display_name": contributor.display_name, "biography": contributor.biography, "avatar_url": contributor.avatar_url, "website_url": contributor.website_url, "social_links": json.loads(contributor.social_links_json or "[]")} if contributor else None, "organization": {"id": organization.id, "display_name": organization.display_name, "biography": organization.biography, "logo_url": organization.logo_url, "website_url": organization.website_url, "social_links": json.loads(organization.social_links_json or "[]")} if organization else None, "editorial_publication_is_not_fie_authorization": True}
    if not public: result["publication_permission"] = row.publication_permission
    return result

@app.get("/draft-order/current")
def current_draft_order():
    """BETA-13: the projected draft order new drafts use, with its provenance (public, read-only)."""
    from .apps.draft_order_source import current_snapshot
    snapshot, provenance = current_snapshot()
    return {**snapshot, "provenance": provenance}

@app.get("/prospects/{application_prospect_ref:path}/contributor-reports")
def public_contributor_reports(application_prospect_ref: str, db: Session = Depends(get_db)):
    rows = db.query(models.ContributorScoutingReport).filter(models.ContributorScoutingReport.application_prospect_ref == application_prospect_ref, models.ContributorScoutingReport.status == "PUBLISHED", models.ContributorScoutingReport.publication_permission.is_(True)).order_by(models.ContributorScoutingReport.featured.desc(), models.ContributorScoutingReport.updated_at.desc()).all()
    return [_report_dict(row, db, public=True) for row in rows]

@app.get("/admin/scouting/organizations")
def admin_scouting_organizations(db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    return db.query(models.ScoutingContributorOrganization).order_by(models.ScoutingContributorOrganization.display_name).all()

@app.post("/admin/scouting/organizations")
def create_scouting_organization(payload: schemas.ContributorOrganizationWrite, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    row = models.ScoutingContributorOrganization(display_name=_safe_text(payload.display_name, "Display name", 160), biography=_safe_text(payload.biography, "Biography", 5000), logo_url=_safe_url(payload.logo_url, "Logo"), website_url=_safe_url(payload.website_url, "Website"), social_links_json=json.dumps(_validated_links(payload.social_links, "Social link")), created_by=identity.user_id, updated_by=identity.user_id)
    db.add(row); db.flush(); _audit(db, "ORGANIZATION", row.id, "CREATE", identity.user_id); db.commit(); db.refresh(row); return row

@app.get("/admin/scouting/contributors")
def admin_scouting_contributors(db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    return db.query(models.ScoutingContributor).order_by(models.ScoutingContributor.display_name).all()

@app.post("/admin/scouting/contributors")
def create_scouting_contributor(payload: schemas.ContributorWrite, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    if not db.query(models.ScoutingContributorOrganization).filter(models.ScoutingContributorOrganization.id == payload.organization_id).first(): raise HTTPException(status_code=422, detail="Contributor organization not found")
    row = models.ScoutingContributor(organization_id=payload.organization_id, display_name=_safe_text(payload.display_name, "Display name", 160), biography=_safe_text(payload.biography, "Biography", 5000), avatar_url=_safe_url(payload.avatar_url, "Avatar"), website_url=_safe_url(payload.website_url, "Website"), social_links_json=json.dumps(_validated_links(payload.social_links, "Social link")), created_by=identity.user_id, updated_by=identity.user_id)
    db.add(row); db.flush(); _audit(db, "CONTRIBUTOR", row.id, "CREATE", identity.user_id); db.commit(); db.refresh(row); return row

@app.get("/admin/scouting/reports")
def admin_scouting_reports(db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    return [_report_dict(row, db) for row in db.query(models.ContributorScoutingReport).order_by(models.ContributorScoutingReport.updated_at.desc()).limit(500).all()]

@app.post("/admin/scouting/reports")
def create_scouting_report(payload: schemas.ContributorScoutingReportWrite, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    data = _validated_report_payload(payload)
    if not db.query(models.ScoutingContributor).filter(models.ScoutingContributor.id == payload.contributor_id, models.ScoutingContributor.organization_id == payload.organization_id).first(): raise HTTPException(status_code=422, detail="Contributor attribution is invalid")
    row = models.ContributorScoutingReport(**data, created_by=identity.user_id, updated_by=identity.user_id); db.add(row); db.flush()
    db.add(models.ContributorScoutingReportRevision(report_id=row.id, revision_number=1, snapshot_json=json.dumps(data, default=str), change_summary=_safe_text(payload.change_summary, "Change summary", 500), actor_user_id=identity.user_id)); _audit(db, "REPORT", row.id, "CREATE_DRAFT", identity.user_id); db.commit(); db.refresh(row); return _report_dict(row, db)

@app.put("/admin/scouting/reports/{report_id}")
def edit_scouting_report(report_id: int, payload: schemas.ContributorScoutingReportWrite, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    row = db.query(models.ContributorScoutingReport).filter(models.ContributorScoutingReport.id == report_id).first()
    if not row: raise HTTPException(status_code=404, detail="Scouting report not found")
    data = _validated_report_payload(payload)
    for key, value in data.items(): setattr(row, key, value)
    row.revision_number += 1; row.updated_by = identity.user_id
    db.add(models.ContributorScoutingReportRevision(report_id=row.id, revision_number=row.revision_number, snapshot_json=json.dumps(data, default=str), change_summary=_safe_text(payload.change_summary, "Change summary", 500), actor_user_id=identity.user_id)); _audit(db, "REPORT", row.id, "REVISE", identity.user_id, {"revision": row.revision_number}); db.commit(); db.refresh(row); return _report_dict(row, db)

# BETA-11: registered before the generic /{action} route, which otherwise captured "evidence"
# as an action and answered 422 "Unsupported report action" (evidence could not be submitted).
@app.post("/admin/scouting/reports/{report_id}/evidence")
def submit_contributor_evidence(report_id: int, payload: schemas.ContributorEvidenceWrite, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    row = db.query(models.ContributorScoutingReport).filter(models.ContributorScoutingReport.id == report_id).first()
    if not row: raise HTTPException(status_code=404, detail="Scouting report not found")
    observation = {key: _safe_text(value, f"Observation {key}", 10000) if isinstance(value, str) else value for key, value in payload.observation.items()}
    evidence = models.ContributorEvidenceSubmission(report_id=row.id, application_prospect_ref=row.application_prospect_ref, contributor_id=row.contributor_id, publisher_independence_key=f"organization:{row.organization_id}", trait_context=_safe_text(payload.trait_context, "Trait", 160) or None, position_context=_safe_text(payload.position_context, "Position", 32) or None, observation_json=json.dumps(observation), evidence_state="SUBMITTED_EDITORIAL_ONLY", evaluation_authorized=False, created_by=identity.user_id, updated_by=identity.user_id)
    db.add(evidence); db.flush(); _audit(db, "EVIDENCE", evidence.id, "SUBMIT_EDITORIAL_ONLY", identity.user_id, {"report_id": row.id}); db.commit(); db.refresh(evidence); return evidence

@app.post("/admin/scouting/reports/{report_id}/{action}")
def transition_scouting_report(report_id: int, action: str, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    statuses = {"publish": "PUBLISHED", "unpublish": "UNPUBLISHED", "archive": "ARCHIVED"}
    if action not in statuses: raise HTTPException(status_code=422, detail="Unsupported report action")
    row = db.query(models.ContributorScoutingReport).filter(models.ContributorScoutingReport.id == report_id).first()
    if not row: raise HTTPException(status_code=404, detail="Scouting report not found")
    if action == "publish" and not row.publication_permission: raise HTTPException(status_code=422, detail="Publication permission is required")
    # BETA-09A editorial safeguard: archived reports are never republished, and a
    # contributor-authored report is published only after its author submitted it.
    if action == "publish" and row.status == "ARCHIVED": raise HTTPException(status_code=409, detail="Archived reports cannot be published")
    if action == "publish" and row.status in {"DRAFT", "REJECTED"} and db.query(models.ContributorScoutingAudit).filter(models.ContributorScoutingAudit.entity_type == "REPORT", models.ContributorScoutingAudit.entity_id == row.id, models.ContributorScoutingAudit.action == "CONTRIBUTOR_CREATE_DRAFT").first() is not None: raise HTTPException(status_code=409, detail="The contributor has not submitted this report")
    row.status = statuses[action]; row.updated_by = identity.user_id
    if action in {"unpublish", "archive"}:
        for evidence in db.query(models.ContributorEvidenceSubmission).filter(models.ContributorEvidenceSubmission.report_id == row.id).all(): evidence.evidence_state = "UNAVAILABLE_REPORT_WITHDRAWN"; evidence.evaluation_authorized = False; evidence.withdrawn_at = datetime.now(timezone.utc); evidence.updated_by = identity.user_id
    _audit(db, "REPORT", row.id, action.upper(), identity.user_id); db.commit(); db.refresh(row); return _report_dict(row, db)

@app.post("/admin/scouting/evidence/{evidence_id}/{action}")
def transition_contributor_evidence(evidence_id: int, action: str, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    evidence = db.query(models.ContributorEvidenceSubmission).filter(models.ContributorEvidenceSubmission.id == evidence_id).first()
    if not evidence: raise HTTPException(status_code=404, detail="Evidence submission not found")
    if action == "qualify": evidence.evidence_state = "QUALIFIED_PENDING_FIE_GATES"; evidence.evaluation_authorized = False
    elif action == "withdraw": evidence.evidence_state = "WITHDRAWN"; evidence.evaluation_authorized = False; evidence.withdrawn_at = datetime.now(timezone.utc)
    else: raise HTTPException(status_code=422, detail="Unsupported evidence action")
    evidence.updated_by = identity.user_id; _audit(db, "EVIDENCE", evidence.id, action.upper(), identity.user_id); db.commit(); db.refresh(evidence); return evidence

# API endpoint to create player
# BETA-08 security correction: writes to shared reference data (players, teams and the
# NFL draft order) were unauthenticated. They now require a content administrator and
# fail closed (503) when no administrator policy is configured. Reads stay public.
@app.post("/players/", response_model=schemas.PlayerBase)
def create_player(player: schemas.PlayerCreate, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    db_player = crud.create_player(db=db, player=player)
    clear_public_lists()
    return db_player

# API endpoint to retrieve player by ID
@app.get("/players/{player_id}", response_model=schemas.PlayerBase)
def get_player(player_id: int, db: Session = Depends(get_db)):
    db_player = crud.get_player(db=db, player_id=player_id)
    if db_player is None:
        raise HTTPException(status_code=404, detail="Player not found")
    return db_player

# API endpoint to retrieve all players from specified year
@app.get("/players/by_year/", response_model=list[schemas.PlayerBase])
def get_players(year: int = 2027, db: Session = Depends(get_db)):
    # Full governed inventory, each row annotated with the backend's own draftability
    # decision (the same check the pick endpoint enforces).
    return cached_list(("players", year), schemas.PlayerBase, lambda: crud.annotate_draftability(crud.get_players(db=db, year=year)))

# API endpoint to update player information
@app.put("/players/{player_id}", response_model=schemas.PlayerBase)
def update_player(player_id: int, player: schemas.PlayerUpdate, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    db_player = crud.update_player(db=db, player_id=player_id, player=player)
    clear_public_lists()
    if db_player is None:
        raise HTTPException(status_code=404, detail="Player not found")
    return db_player

# API endpoint to delete player by ID
@app.delete("/players/{player_id}", response_model=schemas.PlayerBase)
def delete_player(player_id: int, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    db_player = crud.delete_player(db=db, player_id=player_id)
    clear_public_lists()
    if db_player is None:
        raise HTTPException(status_code=404, detail="Player not found")
    return db_player

# API endpoint to create team
@app.post("/teams/", response_model=schemas.TeamBase)
def create_team(team: schemas.TeamCreate, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    db_team = crud.create_team(db=db, team=team)
    clear_public_lists()
    return db_team

# API endpoint to retrieve team by ID
@app.get("/teams/{team_id}", response_model=schemas.TeamBase)
def get_team(team_id: int, db: Session = Depends(get_db)):
    db_team = crud.get_team(db=db, team_id=team_id)
    if db_team is None:
        raise HTTPException(status_code=404, detail="Team not found")
    return db_team

# API endpoint to retrieve all teams from specified year with pagination
@app.get("/teams/", response_model=list[schemas.TeamBase])
def get_teams(year: int = 2026, skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    return cached_list(("teams", year, skip, limit), schemas.TeamBase, lambda: crud.get_teams(db=db, year=year, skip=skip, limit=limit),
                       headers={"Cache-Control": "public, max-age=3600", "ETag": f"teams-v1-{year}"})

# API endpoint to update team information
@app.put("/teams/{team_id}", response_model=schemas.TeamBase)
def update_team(team_id: int, team: schemas.TeamUpdate, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    db_team = crud.update_team(db=db, team_id=team_id, team=team)
    clear_public_lists()
    if db_team is None:
        raise HTTPException(status_code=404, detail="Team not found")
    return db_team

# API endpoint to delete team by ID
@app.delete("/teams/{team_id}", response_model=schemas.TeamBase)
def delete_team(team_id: int, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    db_team = crud.delete_team(db=db, team_id=team_id)
    clear_public_lists()
    if db_team is None:
        raise HTTPException(status_code=404, detail="Team not found")
    return db_team

# API endpoint to create draft pick
@app.post("/draft_picks/", response_model=schemas.DraftPickBase)
def create_draft_pick(draft_pick: schemas.DraftPickCreate, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    db_draft_pick = crud.create_draft_pick(db=db, draft_pick=draft_pick)
    clear_public_lists()
    return db_draft_pick

# API endpoint to retrieve draft pick by ID
@app.get("/draft_picks/{draft_pick_id}", response_model=schemas.DraftPickBase)
def get_draft_pick(draft_pick_id: int, db: Session = Depends(get_db)):
    db_draft_pick = crud.get_draft_pick(db=db, draft_pick_id=draft_pick_id)
    if db_draft_pick is None:
        raise HTTPException(status_code=404, detail="Draft pick not found")
    return db_draft_pick

# API endpoint to retrieve draft picks by round and year
@app.get("/draft_picks/by_rounds/", response_model=list[schemas.DraftPickBase])
def get_draft_picks_by_round(num_rounds: int = 7, year: int = 2026, db: Session = Depends(get_db)):
    return crud.get_draft_picks_by_round(db=db, num_rounds=num_rounds, year=year)

# API endpoint to retrieve all draft picks with pagination and optional year filter
@app.get("/draft_picks/", response_model=list[schemas.DraftPickBase])
def get_draft_picks(year: int = None, skip: int = 0, limit: int = 300, db: Session = Depends(get_db)):
    return cached_list(("draft_picks", year, skip, limit), schemas.DraftPickBase, lambda: crud.get_draft_picks(db=db, year=year, skip=skip, limit=limit))

# API endpoint to update draft pick information
@app.put("/draft_picks/{draft_pick_id}", response_model=schemas.DraftPickBase)
def update_draft_pick(draft_pick_id: int, draft_pick: schemas.DraftPickUpdate, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    db_draft_pick = crud.update_draft_pick(db=db, draft_pick_id=draft_pick_id, draft_pick=draft_pick)
    clear_public_lists()
    if db_draft_pick is None:
        raise HTTPException(status_code=404, detail="Draft pick not found")
    return db_draft_pick

# API endpoint to delete draft pick by ID
@app.delete("/draft_picks/{draft_pick_id}", response_model=schemas.DraftPickBase)
def delete_draft_pick(draft_pick_id: int, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    db_draft_pick = crud.delete_draft_pick(db=db, draft_pick_id=draft_pick_id)
    clear_public_lists()
    if db_draft_pick is None:
        raise HTTPException(status_code=404, detail="Draft pick not found")
    return db_draft_pick

# API endpoint to create mock draft using bootstrap method
@app.post("/mock_drafts/bootstrap", response_model=schemas.MockDraftBase)
def create_mock_draft_bootstrap(
    payload: schemas.MockDraftBootstrapCreate,
    response: Response,
    db: Session = Depends(get_db),
    identity=Depends(require_private_beta_member),
):
    try:
        result = crud.create_mock_draft_bootstrap(db=db, payload=payload, owner_user_id=draft_owner_for_creation(identity))
        response.headers["X-LBHT-Runtime-Build"] = RUNTIME_BUILD_MARKER
        response.headers["X-LBHT-Bootstrap-Implementation"] = BOOTSTRAP_IMPLEMENTATION
        return result
    except ValueError as e:
        raise HTTPException(
            status_code=400,
            detail=f"[{BOOTSTRAP_IMPLEMENTATION}] {e}",
        )

# API endpoint to create mock draft
@app.post("/mock_drafts", response_model=schemas.MockDraftBase)
def create_mock_draft(mock_draft: schemas.MockDraftCreate, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    return crud.create_mock_draft(db=db, mock_draft=mock_draft, owner_user_id=draft_owner_for_creation(identity))

# API endpoint to retrieve mock draft by ID
@app.get("/mock_drafts/{mock_draft_id}", response_model=schemas.MockDraftBase)
def get_mock_draft(mock_draft_id: int, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    require_draft_access(db, mock_draft_id, identity)
    db_mock_draft = crud.get_mock_draft(db=db, mock_draft_id=mock_draft_id)
    if db_mock_draft is None:
        raise HTTPException(status_code=404, detail="Mock draft not found")
    return db_mock_draft

# API endpoint to retrieve all mock drafts with pagination
@app.get("/mock_drafts/", response_model=list[schemas.MockDraftBase])
def get_mock_drafts(skip: int = 0, limit: int = 100, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    return owned_drafts_query(db, identity).offset(skip).limit(limit).all()

# API endpoint to update mock draft information
@app.put("/mock_drafts/{mock_draft_id}", response_model=schemas.MockDraftBase)
def update_mock_draft(mock_draft_id: int, mock_draft: schemas.MockDraftUpdate, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    require_draft_access(db, mock_draft_id, identity)
    db_mock_draft = crud.update_mock_draft(db=db, mock_draft_id=mock_draft_id, mock_draft=mock_draft)
    if db_mock_draft is None:
        raise HTTPException(status_code=404, detail="Mock draft not found")
    return db_mock_draft

# API endpoint to delete mock draft by ID
@app.delete("/mock_drafts/{mock_draft_id}", response_model=schemas.MockDraftBase)
def delete_mock_draft(mock_draft_id: int, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    require_draft_access(db, mock_draft_id, identity)
    db_mock_draft = crud.delete_mock_draft(db=db, mock_draft_id=mock_draft_id)
    if db_mock_draft is None:
        raise HTTPException(status_code=404, detail="Mock draft not found")
    return db_mock_draft

# API endpoint to create mock draft pick
@app.post("/mock_draft_picks", response_model=schemas.MockDraftPickBase)
def create_mock_draft_pick(mock_draft_pick: schemas.MockDraftPickCreate, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    require_draft_access(db, mock_draft_pick.mock_draft_id, identity)
    return crud.create_mock_draft_pick(db=db, mock_draft_pick=mock_draft_pick)

# API endpoint to retrieve mock draft pick by ID
@app.get("/mock_draft_picks/mock_draft_pick/", response_model=schemas.MockDraftPickBase)
def get_mock_draft_pick(mock_draft_pick_id: int, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    require_child_access(db, models.MockDraftPick, mock_draft_pick_id, identity)
    db_mock_draft_pick = crud.get_mock_draft_pick(db=db, mock_draft_pick_id=mock_draft_pick_id)
    if db_mock_draft_pick is None:
        raise HTTPException(status_code=404, detail="Mock draft pick not found")
    return db_mock_draft_pick

# API endpoint to retrieve all mock draft picks for a specific mock draft with pagination
@app.get("/mock_draft_picks/{mock_draft_id}", response_model=list[schemas.MockDraftPickBase])
def get_mock_draft_picks(mock_draft_id: int, skip: int = 0, limit: int = 300, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    require_draft_access(db, mock_draft_id, identity)
    db_mock_draft_picks = crud.get_mock_draft_picks(db=db, mock_draft_id=mock_draft_id, skip=skip, limit=limit)
    if db_mock_draft_picks is None:
        raise HTTPException(status_code=404, detail="Mock draft not found or no picks have been made yet")
    return db_mock_draft_picks

# API endpoint to update mock draft pick information
@app.put("/mock_draft_picks/{mock_draft_pick_id}", response_model=schemas.MockDraftPickBase)
def update_mock_draft_pick(mock_draft_pick_id: int, mock_draft_pick: schemas.MockDraftPickUpdate, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    require_child_access(db, models.MockDraftPick, mock_draft_pick_id, identity)
    db_mock_draft_pick = crud.update_mock_draft_pick(db=db, mock_draft_pick_id=mock_draft_pick_id, mock_draft_pick=mock_draft_pick)
    if db_mock_draft_pick is None:
        raise HTTPException(status_code=404, detail="Mock draft pick not found")
    return db_mock_draft_pick

@app.post("/mock_drafts/{mock_draft_id}/trades", response_model=schemas.MockDraftTradeResult)
def execute_mock_draft_trade(mock_draft_id: int, trade: schemas.MockDraftTradeCreate, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    require_draft_access(db, mock_draft_id, identity)
    return crud.execute_mock_draft_trade(db=db, mock_draft_id=mock_draft_id, trade=trade)

@app.get("/mock_drafts/{mock_draft_id}/draft-capital", response_model=list[schemas.DraftCapitalAssetBase])
def get_draft_capital_assets(mock_draft_id: int, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    require_draft_access(db, mock_draft_id, identity)
    return crud.get_draft_capital_assets(db=db, mock_draft_id=mock_draft_id)

@app.get("/mock_drafts/{mock_draft_id}/transactions", response_model=list[schemas.DraftTransactionBase])
def get_draft_transactions(mock_draft_id: int, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    require_draft_access(db, mock_draft_id, identity)
    return crud.get_draft_transactions(db=db, mock_draft_id=mock_draft_id)

@app.post("/mock_drafts/{mock_draft_id}/result-share")
def create_mock_draft_result_share(mock_draft_id: int, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    return create_result_share(db, mock_draft_id, identity)

@app.delete("/mock_drafts/{mock_draft_id}/result-share")
def revoke_mock_draft_result_shares(mock_draft_id: int, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    return revoke_result_shares(db, mock_draft_id, identity)

# V25.5: durable completed-draft evaluation snapshots (owner or authorized draft access only; first write wins).
@app.get("/mock_drafts/{mock_draft_id}/evaluation-snapshot")
def read_draft_evaluation_snapshots(mock_draft_id: int, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    draft = require_draft_access(db, mock_draft_id, identity)
    # V25.7: "grading" tells the Results page which rules apply and carries the grade; "snapshots" keeps the
    # V25.6 shape (browser-saved grades only) for a page that predates V25.7.
    return {**list_evaluation_snapshots(db, mock_draft_id), "grading": grade_view(db, draft, identity)}

@app.post("/mock_drafts/{mock_draft_id}/evaluation-snapshot")
def write_draft_evaluation_snapshot(mock_draft_id: int, payload: dict, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    draft = require_draft_access(db, mock_draft_id, identity)
    require_owner_of_earlier_draft(db, draft, identity)  # V25.7: owner only; drafts graded by LBHT take no browser grade
    return save_evaluation_snapshot(db, mock_draft_id, payload, identity)

@app.post("/mock_drafts/{mock_draft_id}/evaluation-request")
def request_draft_evaluation(mock_draft_id: int, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    """V25.7: the owner of an earlier draft with no saved grade asks for a grade with the current model."""
    draft = require_draft_access(db, mock_draft_id, identity)
    return {"grading": request_current_model_grade(db, draft, identity)}

@app.post("/mock_drafts/{mock_draft_id}/restart", response_model=schemas.MockDraftRestartResult)
def restart_mock_draft(mock_draft_id: int, restart: schemas.MockDraftRestartCreate, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    require_draft_access(db, mock_draft_id, identity)
    return crud.restart_mock_draft(db=db, mock_draft_id=mock_draft_id, restart=restart)

# API endpoint to delete mock draft pick by ID
@app.delete("/mock_draft_picks/{mock_draft_pick_id}", response_model=schemas.MockDraftPickBase)
def delete_mock_draft_pick(mock_draft_pick_id: int, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    require_child_access(db, models.MockDraftPick, mock_draft_pick_id, identity)
    db_mock_draft_pick = crud.delete_mock_draft_pick(db=db, mock_draft_pick_id=mock_draft_pick_id)
    if db_mock_draft_pick is None:
        raise HTTPException(status_code=404, detail="Mock draft pick not found")
    return db_mock_draft_pick

# API endpoint to create user-controlled team
@app.post("/user_controlled_teams", response_model=schemas.UserControlledTeamBase)
def create_user_controlled_team(user_controlled_team: schemas.UserControlledTeamCreate, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    require_draft_access(db, user_controlled_team.mock_draft_id, identity)
    return crud.create_user_controlled_team(db=db, user_controlled_team=user_controlled_team)

# API endpoint to retrieve user-controlled team by ID
@app.get("/user_controlled_teams/{mock_draft_id}", response_model=list[schemas.UserControlledTeamBase])
def get_user_controlled_teams(mock_draft_id: int, skip: int = 0, limit: int = 32, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    require_draft_access(db, mock_draft_id, identity)
    db_user_controlled_teams = crud.get_user_controlled_teams(db=db, mock_draft_id=mock_draft_id, skip=skip, limit=limit)
    if db_user_controlled_teams is None:
        raise HTTPException(status_code=404, detail="Mock draft not found")
    return db_user_controlled_teams

# API endpoint to update user-controlled team information
@app.put("/user_controlled_teams/{user_controlled_team_id}", response_model=schemas.UserControlledTeamBase)
def update_user_controlled_team(user_controlled_team_id: int, user_controlled_team: schemas.UserControlledTeamUpdate, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    require_child_access(db, models.UserControlledTeam, user_controlled_team_id, identity)
    db_user_controlled_team = crud.update_user_controlled_team(db=db, user_controlled_team_id=user_controlled_team_id, user_controlled_team=user_controlled_team)
    if db_user_controlled_team is None:
        raise HTTPException(status_code=404, detail="User does not control this team")
    return db_user_controlled_team

# API endpoint to delete user-controlled team by ID
@app.delete("/user_controlled_teams/{user_controlled_team_id}", response_model=schemas.UserControlledTeamBase)
def delete_user_controlled_team(user_controlled_team_id: int, db: Session = Depends(get_db), identity=Depends(require_private_beta_member)):
    require_child_access(db, models.UserControlledTeam, user_controlled_team_id, identity)
    db_user_controlled_team = crud.delete_user_controlled_team(db=db, user_controlled_team_id=user_controlled_team_id)
    if db_user_controlled_team is None:
        raise HTTPException(status_code=404, detail="User does not control this team")
    return db_user_controlled_team
