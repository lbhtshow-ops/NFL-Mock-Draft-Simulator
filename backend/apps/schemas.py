"""
Defines Pydantic schemas for creating, reading, and updating players, teams, draft picks, mock drafts, mock draft picks, and user-controlled teams in the PostgreSQL database.
"""


# Import necessary packages and modules
from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime


# Pydantic schema to create Player
class PlayerCreate(BaseModel):
    name: str
    position: str
    college: str
    rank: int
    year: int

# Pydantic schema to read Player data
class PlayerBase(BaseModel):
    id: int
    name: str
    position: str
    college: str
    rank: int
    year: int
    # Deterministic application-layer bridge only; this is not a canonical FID identifier.
    application_prospect_ref: Optional[str] = None
    # Backend-authoritative selectability (additive). None = not governed by the runtime policy.
    draftable: Optional[bool] = None
    draftability_reason: Optional[str] = None

    class Config:
        from_attributes = True

# Pydantic schema to update Player data
class PlayerUpdate(BaseModel):
    name: Optional[str] = None
    position: Optional[str] = None
    college: Optional[str] = None
    rank: Optional[int] = None
    year: Optional[int] = None

# Pydantic schema to create Team
class TeamCreate(BaseModel):
    name: str
    qb: int
    rb: int
    wr: int
    te: int
    ot: int
    iol: int
    de: int
    dt: int
    lb: int
    cb: int
    s: int
    year: int

# Pydantic schema to read Team data
class TeamBase(BaseModel):
    id: int
    name: str
    qb: int
    rb: int
    wr: int
    te: int
    ot: int
    iol: int
    de: int
    dt: int
    lb: int
    cb: int
    s: int
    year: int

    class Config:
        from_attributes = True

# Pydantic schema to update Team data
class TeamUpdate(BaseModel):
    name: Optional[str] = None
    qb: Optional[int] = None
    rb: Optional[int] = None
    wr: Optional[int] = None
    te: Optional[int] = None
    ot: Optional[int] = None
    iol: Optional[int] = None
    de: Optional[int] = None
    dt: Optional[int] = None
    lb: Optional[int] = None
    cb: Optional[int] = None
    s: Optional[int] = None
    year: Optional[int] = None

# Pydantic schema to create DraftPick
class DraftPickCreate(BaseModel):
    pick_number: int
    round: int
    year: int
    current_team_id: int
    original_team_id: int

# Pydantic schema to read DraftPick data
class DraftPickBase(BaseModel):
    id: int
    pick_number: int
    round: int
    year: int
    current_team_id: int
    original_team_id: int

    class Config:
        from_attributes = True

# Pydantic schema to update DraftPick data
class DraftPickUpdate(BaseModel):
    pick_number: Optional[int] = None
    round: Optional[int] = None
    year: Optional[int] = None
    current_team_id: Optional[int] = None
    original_team_id: Optional[int] = None

# Pydantic schema to create MockDraft with user team IDs
class MockDraftBootstrapCreate(BaseModel):
    name: Optional[str] = "Mock Draft"
    num_rounds: int
    year: int
    user_team_ids: List[int]
    draft_mode: Optional[str] = "standard"
    runtime_contract_version: Optional[str] = "2.1"

# Pydantic schema to create MockDraft
class MockDraftCreate(BaseModel):
    name: Optional[str] = "Mock Draft"
    num_rounds: int
    year: int

# Pydantic schema to read MockDraft data
class MockDraftBase(BaseModel):
    id: int
    name: str
    num_rounds: int
    year: int
    runtime_contract_version: Optional[str] = "1.0"
    draft_mode: Optional[str] = "standard"
    variation_epoch: Optional[int] = 0
    prospect_source: Optional[str] = None
    prospect_projection_version: Optional[str] = None
    prospect_inventory_version: Optional[str] = None
    prospect_inventory_status: Optional[str] = None
    prospect_count: Optional[int] = None
    draft_order_source_year: Optional[int] = None
    draft_order_materialized: Optional[bool] = False
    draft_order_status: Optional[str] = None
    draft_order_snapshot_id: Optional[str] = None
    preview_limited: Optional[bool] = False
    runtime_status: Optional[str] = None

    class Config:
        from_attributes = True

# Pydantic schema to update MockDraft data
class MockDraftUpdate(BaseModel):
    name: Optional[str] = None
    num_rounds: Optional[str] = None
    year: Optional[int] = None

# Pydantic schema to create MockDraftPick
class MockDraftPickCreate(BaseModel):
    mock_draft_id: int
    team_id: int
    draft_pick_id: int
    original_team_id: int

# Pydantic schema to read MockDraftPick data
class MockDraftPickBase(BaseModel):
    id: int
    mock_draft_id: int
    player_id: Optional[int]
    team_id: int
    draft_pick_id: int
    original_team_id: int

    draft_pick: DraftPickBase
    team: TeamBase
    player: Optional[PlayerBase]
    original_team: TeamBase

    class Config:
        from_attributes = True

# Pydantic schema to update MockDraftPick data
class MockDraftPickUpdate(BaseModel):
    mock_draft_id: Optional[int] = None
    player_id: Optional[int] = None
    team_id: Optional[int] = None
    draft_pick_id: Optional[int] = None
    original_team_id: Optional[int] = None

class MockDraftTradeChange(BaseModel):
    asset_type: str = "SELECTION"
    mock_draft_pick_id: Optional[int] = None
    asset_uid: Optional[str] = None
    expected_team_id: int
    receiving_team_id: int

class MockDraftTradeCreate(BaseModel):
    changes: list[MockDraftTradeChange]
    transaction_uid: Optional[str] = None
    initiator_type: str = "USER_INITIATED"

class MockDraftTradeResult(BaseModel):
    mock_draft_id: int
    updated_pick_ids: list[int]
    updated_asset_uids: list[str] = []
    status: str
    transaction_uid: Optional[str] = None
    replayed: bool = False

class DraftTransactionAssetBase(BaseModel):
    asset_type: str
    asset_ref: str
    previous_team_id: int
    new_team_id: int
    asset_metadata_json: str
    class Config:
        from_attributes = True

class DraftTransactionBase(BaseModel):
    transaction_uid: str
    mock_draft_id: int
    transaction_type: str
    initiator_type: str
    status: str
    participating_team_ids_json: str
    created_at: datetime
    assets: list[DraftTransactionAssetBase] = Field(default_factory=list)

class MockDraftRestartCreate(BaseModel):
    transaction_uid: str
    initiator_type: str = "USER_INITIATED"

class MockDraftRestartResult(BaseModel):
    mock_draft_id: int
    transaction_uid: str
    status: str
    restored_pick_count: int
    restored_capital_count: int
    cleared_selection_count: int
    replayed: bool = False
    variation_epoch: Optional[int] = None

class DraftCapitalAssetBase(BaseModel):
    id: int
    mock_draft_id: int
    asset_uid: str
    draft_year: int
    round: int
    overall_pick: Optional[int] = None
    original_team_id: int
    current_team_id: int
    ownership_status: str
    selection_status: str
    conditional_restriction: Optional[str] = None
    source_refs_json: str
    compensatory: bool
    forfeited: bool
    baseline_snapshot_id: str
    class Config:
        from_attributes = True

class LBHTPromotionWrite(BaseModel):
    headline: str
    detail: str = ""
    content_type: str = "LBHT"
    sponsor_name: Optional[str] = None
    logo_url: Optional[str] = None
    destination_url: Optional[str] = None
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    rotation_weight: int = 1
    paused: bool = False
    placement_draft_wire: bool = True
    placement_live_wire: bool = False

class LBHTPromotionBase(LBHTPromotionWrite):
    id: int
    status: str
    created_at: datetime
    updated_at: datetime
    class Config:
        from_attributes = True

class ContributorOrganizationWrite(BaseModel):
    display_name: str
    biography: str = ""
    logo_url: Optional[str] = None
    website_url: Optional[str] = None
    social_links: list[str] = []

class ContributorWrite(BaseModel):
    organization_id: int
    display_name: str
    biography: str = ""
    avatar_url: Optional[str] = None
    website_url: Optional[str] = None
    social_links: list[str] = []

class ContributorScoutingReportWrite(BaseModel):
    application_prospect_ref: str
    organization_id: int
    contributor_id: int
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
    featured: bool = False
    change_summary: str = ""

class ContributorEvidenceWrite(BaseModel):
    trait_context: Optional[str] = None
    position_context: Optional[str] = None
    observation: dict

# Pydantic schema to create UserControlledTeam
class UserControlledTeamCreate(BaseModel):
    mock_draft_id: int
    team_id: int

# Pydantic schema to read UserControlledTeam data
class UserControlledTeamBase(BaseModel):
    id: int
    mock_draft_id: int
    team_id: int

    class Config:
        from_attributes = True

# Pydantic schema to update UserControlledTeam data
class UserControlledTeamUpdate(BaseModel):
    mock_draft_id: Optional[int] = None
    team_id: Optional[int] = None
