"""Create persistent contributor scouting intelligence and audit tables.

Revision ID: c34f1e2a9b01
Revises: b82d41f0c321
"""
from alembic import op
import sqlalchemy as sa

revision = "c34f1e2a9b01"
down_revision = "b82d41f0c321"
branch_labels = None
depends_on = None

def timestamps():
    return [sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False), sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)]

def upgrade():
    op.create_table("scouting_contributor_organizations", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("display_name", sa.String(160), nullable=False, unique=True), sa.Column("biography", sa.Text(), nullable=False, server_default=""), sa.Column("logo_url", sa.String(2048)), sa.Column("website_url", sa.String(2048)), sa.Column("social_links_json", sa.Text(), nullable=False, server_default="[]"), sa.Column("status", sa.String(20), nullable=False, server_default="ACTIVE"), sa.Column("created_by", sa.String(36), nullable=False), sa.Column("updated_by", sa.String(36), nullable=False), *timestamps())
    op.create_index("ix_scouting_contributor_organizations_status", "scouting_contributor_organizations", ["status"])
    op.create_table("scouting_contributors", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("organization_id", sa.Integer(), sa.ForeignKey("scouting_contributor_organizations.id"), nullable=False), sa.Column("display_name", sa.String(160), nullable=False), sa.Column("biography", sa.Text(), nullable=False, server_default=""), sa.Column("avatar_url", sa.String(2048)), sa.Column("website_url", sa.String(2048)), sa.Column("social_links_json", sa.Text(), nullable=False, server_default="[]"), sa.Column("status", sa.String(20), nullable=False, server_default="ACTIVE"), sa.Column("created_by", sa.String(36), nullable=False), sa.Column("updated_by", sa.String(36), nullable=False), *timestamps())
    op.create_index("ix_scouting_contributors_organization", "scouting_contributors", ["organization_id"])
    op.create_table("contributor_scouting_reports", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("application_prospect_ref", sa.String(220), nullable=False), sa.Column("organization_id", sa.Integer(), sa.ForeignKey("scouting_contributor_organizations.id"), nullable=False), sa.Column("contributor_id", sa.Integer(), sa.ForeignKey("scouting_contributors.id"), nullable=False), sa.Column("title", sa.String(220), nullable=False), sa.Column("report_type", sa.String(32), nullable=False, server_default="FULL_REPORT"), sa.Column("sections_json", sa.Text(), nullable=False, server_default="{}"), sa.Column("grade_value", sa.String(40)), sa.Column("grade_scale", sa.String(120)), sa.Column("observation_date", sa.DateTime(timezone=True)), sa.Column("film_context", sa.Text(), nullable=False, server_default=""), sa.Column("references_json", sa.Text(), nullable=False, server_default="[]"), sa.Column("video_url", sa.String(2048)), sa.Column("publication_permission", sa.Boolean(), nullable=False, server_default=sa.false()), sa.Column("featured", sa.Boolean(), nullable=False, server_default=sa.false()), sa.Column("status", sa.String(20), nullable=False, server_default="DRAFT"), sa.Column("revision_number", sa.Integer(), nullable=False, server_default="1"), sa.Column("created_by", sa.String(36), nullable=False), sa.Column("updated_by", sa.String(36), nullable=False), *timestamps())
    op.create_index("ix_contributor_reports_prospect_status", "contributor_scouting_reports", ["application_prospect_ref", "status"])
    op.create_table("contributor_scouting_report_revisions", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("report_id", sa.Integer(), sa.ForeignKey("contributor_scouting_reports.id"), nullable=False), sa.Column("revision_number", sa.Integer(), nullable=False), sa.Column("snapshot_json", sa.Text(), nullable=False), sa.Column("change_summary", sa.String(500), nullable=False, server_default=""), sa.Column("actor_user_id", sa.String(36), nullable=False), sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False), sa.UniqueConstraint("report_id", "revision_number", name="uq_contributor_report_revision"))
    op.create_table("contributor_evidence_submissions", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("report_id", sa.Integer(), sa.ForeignKey("contributor_scouting_reports.id"), nullable=False), sa.Column("application_prospect_ref", sa.String(220), nullable=False), sa.Column("contributor_id", sa.Integer(), sa.ForeignKey("scouting_contributors.id"), nullable=False), sa.Column("publisher_independence_key", sa.String(220), nullable=False), sa.Column("trait_context", sa.String(160)), sa.Column("position_context", sa.String(32)), sa.Column("observation_json", sa.Text(), nullable=False), sa.Column("evidence_state", sa.String(32), nullable=False, server_default="SUBMITTED_EDITORIAL_ONLY"), sa.Column("evaluation_authorized", sa.Boolean(), nullable=False, server_default=sa.false()), sa.Column("withdrawn_at", sa.DateTime(timezone=True)), sa.Column("created_by", sa.String(36), nullable=False), sa.Column("updated_by", sa.String(36), nullable=False), *timestamps())
    op.create_index("ix_contributor_evidence_prospect_state", "contributor_evidence_submissions", ["application_prospect_ref", "evidence_state"])
    op.create_table("contributor_scouting_audit", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("entity_type", sa.String(40), nullable=False), sa.Column("entity_id", sa.Integer(), nullable=False), sa.Column("action", sa.String(40), nullable=False), sa.Column("actor_user_id", sa.String(36), nullable=False), sa.Column("details_json", sa.Text(), nullable=False, server_default="{}"), sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False))
    op.create_index("ix_contributor_audit_entity", "contributor_scouting_audit", ["entity_type", "entity_id", "created_at"])

def downgrade():
    op.drop_table("contributor_scouting_audit")
    op.drop_table("contributor_evidence_submissions")
    op.drop_table("contributor_scouting_report_revisions")
    op.drop_table("contributor_scouting_reports")
    op.drop_table("scouting_contributors")
    op.drop_table("scouting_contributor_organizations")
