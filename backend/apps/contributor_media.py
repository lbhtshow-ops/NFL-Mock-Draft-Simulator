"""Maintenance RC: contributor scouting media uploads and administrator member search.

Media (organization logos, analyst photos)
  * Administrators only. Images arrive as base64 JSON (no multipart dependency), are limited
    to 5 MB, must decode as PNG, JPEG or WebP and are never stored as sent: they are decoded,
    flattened to a single frame, resized (logos fit 512 px, photos are cropped square to 400 px)
    and re-encoded as WebP without metadata. Re-encoding strips EXIF/GPS data and defeats
    polyglot files.
  * Stored privately in Postgres (`scouting_media_assets`, migration b7d41e9c2a60, written
    but NOT applied). An organization's `logo_url` or analyst's `avatar_url` then holds the
    relative path /scouting/media/<id>.webp; the frontend resolves it against the API origin.
  * GET /scouting/media/<id>.webp serves an asset only while an ACTIVE organization or analyst
    references it. Replaced and removed images are deleted, so nothing lingers publicly.

Member search
  * Administrators only. Looks up LBHT member accounts by username prefix or exact email
    so an analyst can be linked without copying account ids by hand.
  * Least privilege: the members platform exposes one function, lbht_admin_member_lookup, that returns
    only id, username and email (max 10) and only to a members-platform administrator. MDS calls it with
    the administrator's own access token; MDS holds no directory or service-role credential. Until the
    function is installed the endpoint answers 503 and the page falls back to linking by account id.
  * Every search is audited (whether it was a username or email search and how many accounts
    matched; neither the query text nor the results are stored).
"""

import base64
import hashlib
import io
import re
import uuid

import requests
from fastapi import APIRouter, Depends, Header, HTTPException, Query, Response
from pydantic import BaseModel
from sqlalchemy import Column, DateTime, Integer, LargeBinary, String, func, inspect
from sqlalchemy.orm import Session

from ..database import Base
from . import models
from .promotion_authorization import _trusted_auth_config, require_content_administrator

router = APIRouter()

MAX_UPLOAD_BYTES = 5 * 1024 * 1024
MAX_SOURCE_PIXELS = 40_000_000
ALLOWED_FORMATS = {"PNG", "JPEG", "WEBP"}
MEDIA_PATH = "/scouting/media/"
MEDIA_PATTERN = re.compile(r"^/scouting/media/([0-9a-f-]{36})\.webp$")
KINDS = {"logo": (512, False), "avatar": (400, True)}


class ScoutingMediaAsset(Base):
    __tablename__ = "scouting_media_assets"

    id = Column(String(36), primary_key=True)
    kind = Column(String(16), nullable=False)
    entity_type = Column(String(20), nullable=False, index=True)
    entity_id = Column(Integer, nullable=False, index=True)
    content_type = Column(String(40), nullable=False, default="image/webp")
    data = Column(LargeBinary, nullable=False)
    sha256 = Column(String(64), nullable=False)
    width = Column(Integer, nullable=False)
    height = Column(Integer, nullable=False)
    byte_size = Column(Integer, nullable=False)
    created_by = Column(String(36), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())


class MediaUploadWrite(BaseModel):
    data_base64: str
    filename: str = ""


def get_db():
    from .. import main
    yield from main.get_db()


def _audit(db, entity_type, entity_id, action, actor, details=None):
    from .. import main
    main._audit(db, entity_type, entity_id, action, actor, details)


def optimize_image(raw: bytes, kind: str):
    """Validate and re-encode. Returns (webp_bytes, width, height). Raises HTTPException 422."""
    try:
        from PIL import Image, ImageOps
    except ImportError as exc:  # dependency is in requirements; fail closed if absent
        raise HTTPException(status_code=503, detail="Image processing is unavailable on this server") from exc
    if not raw or len(raw) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=422, detail="Images must be 5 MB or smaller")
    Image.MAX_IMAGE_PIXELS = MAX_SOURCE_PIXELS
    try:
        probe = Image.open(io.BytesIO(raw))
        if probe.format not in ALLOWED_FORMATS:
            raise HTTPException(status_code=422, detail="Use a PNG, JPEG or WebP image")
        # Pillow only refuses at twice MAX_IMAGE_PIXELS (it merely warns in between), so check the header size
        # explicitly before any pixel data is decoded.
        if probe.size[0] * probe.size[1] > MAX_SOURCE_PIXELS:
            raise HTTPException(status_code=422, detail="That image is too large in pixels; use one under 40 megapixels")
        probe.verify()  # structural check; the image must be reopened after verify()
        image = Image.open(io.BytesIO(raw))
        image.seek(0)  # first frame only (animated images are flattened)
        image = ImageOps.exif_transpose(image)
        image.load()
    except HTTPException:
        raise
    except Exception as exc:  # decompression bombs, truncated or disguised files
        raise HTTPException(status_code=422, detail="That file is not a readable image") from exc
    if min(image.size) < 64:
        raise HTTPException(status_code=422, detail="Images must be at least 64 pixels wide and tall")
    size, square = KINDS[kind]
    image = image.convert("RGBA")
    if square:
        image = ImageOps.fit(image, (size, size), method=Image.Resampling.LANCZOS)
    else:
        image.thumbnail((size, size), Image.Resampling.LANCZOS)
    out = io.BytesIO()
    image.save(out, format="WEBP", quality=86, method=6)  # no exif/icc/xmp written
    return out.getvalue(), image.width, image.height


def _decode(payload: MediaUploadWrite) -> bytes:
    text = str(payload.data_base64 or "")
    if text.startswith("data:"):
        text = text.split(",", 1)[-1]
    if len(text) > (MAX_UPLOAD_BYTES * 4) // 3 + 8:
        raise HTTPException(status_code=422, detail="Images must be 5 MB or smaller")
    try:
        return base64.b64decode(text, validate=True)
    except Exception as exc:
        raise HTTPException(status_code=422, detail="The upload could not be read") from exc


def _asset_id(url):
    match = MEDIA_PATTERN.match(str(url or ""))
    return match.group(1) if match else None


def _entity(db, entity_type, entity_id):
    model = models.ScoutingContributorOrganization if entity_type == "ORGANIZATION" else models.ScoutingContributor
    row = db.query(model).filter(model.id == entity_id).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Organization not found" if entity_type == "ORGANIZATION" else "Analyst not found")
    return row


def _require_media_table(db):
    """Release window (V25.6): the backend deploys before migration b7d41e9c2a60, so the table can be absent for a few
    minutes. Answer 503 instead of a 500 until it exists; nothing else in the backend depends on it."""
    if not inspect(db.get_bind()).has_table(ScoutingMediaAsset.__tablename__):
        raise HTTPException(status_code=503, detail="Image uploads are being enabled; try again in a few minutes")


def _set_image(db, entity_type, entity_id, kind, payload, identity):
    _require_media_table(db)
    row = _entity(db, entity_type, entity_id)
    field = "logo_url" if kind == "logo" else "avatar_url"
    data, width, height = optimize_image(_decode(payload), kind)
    asset = ScoutingMediaAsset(id=str(uuid.uuid4()), kind=kind, entity_type=entity_type, entity_id=entity_id, data=data, sha256=hashlib.sha256(data).hexdigest(), width=width, height=height, byte_size=len(data), created_by=identity.user_id)
    previous = _asset_id(getattr(row, field))
    db.add(asset)
    setattr(row, field, f"{MEDIA_PATH}{asset.id}.webp")
    row.updated_by = identity.user_id
    if previous:
        db.query(ScoutingMediaAsset).filter(ScoutingMediaAsset.id == previous).delete()
    _audit(db, entity_type, entity_id, "REPLACE_IMAGE" if previous else "UPLOAD_IMAGE", identity.user_id, {"kind": kind, "asset_id": asset.id, "sha256": asset.sha256, "bytes": len(data), "width": width, "height": height})
    db.commit()
    return {field: getattr(row, field), "width": width, "height": height, "bytes": len(data)}


def _remove_image(db, entity_type, entity_id, kind, identity):
    _require_media_table(db)
    row = _entity(db, entity_type, entity_id)
    field = "logo_url" if kind == "logo" else "avatar_url"
    previous = _asset_id(getattr(row, field))
    setattr(row, field, None)
    row.updated_by = identity.user_id
    if previous:
        db.query(ScoutingMediaAsset).filter(ScoutingMediaAsset.id == previous).delete()
    _audit(db, entity_type, entity_id, "REMOVE_IMAGE", identity.user_id, {"kind": kind, "asset_id": previous})
    db.commit()
    return {field: None}


@router.put("/admin/scouting/organizations/{organization_id}/logo")
def upload_organization_logo(organization_id: int, payload: MediaUploadWrite, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    return _set_image(db, "ORGANIZATION", organization_id, "logo", payload, identity)


@router.delete("/admin/scouting/organizations/{organization_id}/logo")
def remove_organization_logo(organization_id: int, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    return _remove_image(db, "ORGANIZATION", organization_id, "logo", identity)


@router.put("/admin/scouting/contributors/{contributor_id}/avatar")
def upload_contributor_avatar(contributor_id: int, payload: MediaUploadWrite, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    return _set_image(db, "CONTRIBUTOR", contributor_id, "avatar", payload, identity)


@router.delete("/admin/scouting/contributors/{contributor_id}/avatar")
def remove_contributor_avatar(contributor_id: int, db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    return _remove_image(db, "CONTRIBUTOR", contributor_id, "avatar", identity)


@router.get("/scouting/media/{asset_file}")
def scouting_media(asset_file: str, db: Session = Depends(get_db)):
    match = re.fullmatch(r"([0-9a-f-]{36})\.webp", asset_file)
    if not match:
        raise HTTPException(status_code=404, detail="Not found")
    _require_media_table(db)
    asset = db.query(ScoutingMediaAsset).filter(ScoutingMediaAsset.id == match.group(1)).first()
    path = f"{MEDIA_PATH}{asset_file}"
    referenced = asset is not None and (
        db.query(models.ScoutingContributorOrganization).filter(models.ScoutingContributorOrganization.logo_url == path, models.ScoutingContributorOrganization.status == "ACTIVE").first() is not None
        or db.query(models.ScoutingContributor).filter(models.ScoutingContributor.avatar_url == path, models.ScoutingContributor.status == "ACTIVE").first() is not None
    )
    if not referenced:
        raise HTTPException(status_code=404, detail="Not found")
    return Response(content=asset.data, media_type="image/webp", headers={"Cache-Control": "public, max-age=300, must-revalidate", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'", "ETag": f'"{asset.sha256}"'})


# ---- Administrator member search ------------------------------------------------------

USERNAME_QUERY = re.compile(r"^[A-Za-z0-9_]{3,32}$")
EMAIL_QUERY = re.compile(r"^[^\s@,()*]{1,64}@[^\s@,()*]{1,190}\.[A-Za-z]{2,24}$")


def _directory_lookup(query: str, authorization: str | None):
    """Least privilege: the members platform's lbht_admin_member_lookup function (migration
    docs/maintenance-rc/members-platform/202612100001_admin_member_lookup.sql) is called with the
    administrator's OWN access token and the public anon key. The function returns only id, username and
    email (max 10) and only to a members-platform administrator. No service-role or other server credential."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="LBHT authentication required")
    try:
        origin, anon_key = _trusted_auth_config()
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Member search is not configured on this server") from exc
    try:
        response = requests.post(f"{origin}/rest/v1/rpc/lbht_admin_member_lookup", json={"p_query": query}, headers={"apikey": anon_key, "Authorization": authorization, "Accept": "application/json", "Content-Type": "application/json"}, timeout=8)
    except requests.RequestException as exc:
        raise HTTPException(status_code=503, detail="Member search is temporarily unavailable") from exc
    if response.status_code == 404:
        raise HTTPException(status_code=503, detail="Member search is not set up on the members platform yet")
    if response.status_code in (401, 403):
        raise HTTPException(status_code=403, detail="Your members-platform account is not an administrator")
    if response.status_code == 400:
        raise HTTPException(status_code=422, detail="Enter at least three characters of a username, or a full email address")
    if response.status_code != 200:
        raise HTTPException(status_code=503, detail="Member search is temporarily unavailable")
    rows = response.json()
    rows = rows if isinstance(rows, list) else []
    return [{"account_user_id": str(row.get("id")), "username": row.get("username"), "email": row.get("email")} for row in rows if row.get("id")]


@router.get("/admin/scouting/members/search")
def search_members(q: str = Query(..., min_length=3, max_length=254), authorization: str | None = Header(default=None), db: Session = Depends(get_db), identity=Depends(require_content_administrator)):
    query = q.strip()
    if not (USERNAME_QUERY.fullmatch(query) or EMAIL_QUERY.fullmatch(query)):
        raise HTTPException(status_code=422, detail="Enter at least three characters of a username, or a full email address")
    results = _directory_lookup(query, authorization)
    linked = {row.account_user_id: row for row in db.query(models.ScoutingContributor).filter(models.ScoutingContributor.account_user_id.isnot(None)).all()}
    _audit(db, "MEMBER_SEARCH", 0, "SEARCH", identity.user_id, {"query_kind": "email" if "@" in query else "username", "result_count": len(results)})
    db.commit()
    return [{**row, "linked_contributor": ({"id": linked[row["account_user_id"]].id, "display_name": linked[row["account_user_id"]].display_name} if row["account_user_id"] in linked else None)} for row in results]
