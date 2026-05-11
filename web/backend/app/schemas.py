from __future__ import annotations

from datetime import datetime
from typing import Any, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from app.models import (
    BuildStatus,
    BuildTriggerKind,
    CVEStatus,
    DeployAction,
    DeployStatus,
    HealthStatus,
    ServerGroup,
    Severity,
    ValidationStatus,
)


# --- CVE ---


class CVECreate(BaseModel):
    cve_id: str
    title: Optional[str] = None
    description: Optional[str] = None
    severity: Severity = Severity.unknown
    published_at: Optional[datetime] = None
    source_url: Optional[str] = None
    patch_urls: Optional[dict | list] = None
    references: Optional[dict | list] = None
    affected_kernel_versions: Optional[list[str]] = None
    status: CVEStatus = CVEStatus.new


class CVERead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    cve_id: str
    title: Optional[str] = None
    description: Optional[str] = None
    severity: Severity
    published_at: Optional[datetime] = None
    source_url: Optional[str] = None
    patch_urls: Optional[dict | list] = None
    references: Optional[dict | list] = None
    affected_kernel_versions: Optional[list[str]] = None
    status: CVEStatus
    created_at: datetime
    updated_at: datetime


class CVEList(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    cve_id: str
    title: Optional[str] = None
    severity: Severity
    status: CVEStatus
    published_at: Optional[datetime] = None
    updated_at: datetime


class CVEBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    cve_id: str
    severity: Severity
    title: Optional[str] = None


# --- CumulativePatch ---


class CumulativePatchCreate(BaseModel):
    name: str
    kernel_version: str
    cve_ids: list[UUID]


class CumulativePatchRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    kernel_version: str
    module_name: Optional[str] = None
    module_sha256: Optional[str] = None
    build_status: BuildStatus
    validation_status: ValidationStatus
    deb_package_path: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    cves: list[CVEBrief] = Field(default_factory=list)


class CumulativePatchList(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    kernel_version: str
    build_status: BuildStatus
    validation_status: ValidationStatus
    cve_count: int = 0
    created_at: datetime
    updated_at: datetime


class CumulativePatchDetail(CumulativePatchRead):
    builds: list["BuildRead"] = Field(default_factory=list)
    eligible_server_count: int = 0


# --- Build ---


class BuildTrigger(BaseModel):
    """Request body to trigger a cumulative patch build."""
    cumulative_patch_id: UUID


class BuildRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    cumulative_patch_id: UUID
    status: BuildStatus
    queue_position: Optional[int] = None
    started_at: Optional[datetime] = None
    finished_at: Optional[datetime] = None
    logs: Optional[str] = None
    artifacts: Optional[dict | list] = None
    trigger: BuildTriggerKind = Field(validation_alias="build_trigger", serialization_alias="trigger")
    created_at: datetime


class BuildList(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    cumulative_patch_id: UUID
    status: BuildStatus
    queue_position: Optional[int] = None
    started_at: Optional[datetime] = None
    finished_at: Optional[datetime] = None
    trigger: BuildTriggerKind = Field(validation_alias="build_trigger", serialization_alias="trigger")
    created_at: datetime


# --- Server ---


class ServerCreate(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    hostname: str
    ip: Optional[str] = None
    kernel_version: Optional[str] = None
    server_group: ServerGroup = Field(default=ServerGroup.canary, alias="group")
    health_status: HealthStatus = HealthStatus.unknown


class ServerRead(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: UUID
    hostname: str
    ip: Optional[str] = None
    kernel_version: Optional[str] = None
    server_group: ServerGroup = Field(alias="group")
    last_seen: Optional[datetime] = None
    health_status: HealthStatus
    agent_version: Optional[str] = None
    installed_kernels: Optional[list[str]] = None
    active_livepatch_module: Optional[str] = None
    active_livepatch_sha256: Optional[str] = None
    active_livepatch_cves: Optional[list[str]] = None
    uptime_seconds: Optional[int] = None
    memory_available_mb: Optional[int] = None
    load_average: Optional[float] = None
    reported_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


class ServerList(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: UUID
    hostname: str
    ip: Optional[str] = None
    kernel_version: Optional[str] = None
    server_group: ServerGroup = Field(alias="group")
    health_status: HealthStatus
    active_livepatch_module: Optional[str] = None
    last_seen: Optional[datetime] = None
    reported_at: Optional[datetime] = None


# --- Agent ---


class AgentReport(BaseModel):
    hostname: str
    ip: Optional[str] = None
    kernel_version: str
    agent_version: str = "1.0.0"
    installed_kernels: list[str] = Field(default_factory=list)
    active_livepatch_module: Optional[str] = None
    active_livepatch_sha256: Optional[str] = None
    active_livepatch_cves: list[str] = Field(default_factory=list)
    uptime_seconds: Optional[int] = None
    memory_available_mb: Optional[int] = None
    load_average: Optional[float] = None


class AgentReportResponse(BaseModel):
    server_id: UUID
    status: str
    message: str


# --- Eligibility ---


class EligibilityRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    server_id: UUID
    cumulative_patch_id: UUID
    is_eligible: bool
    reason: Optional[str] = None
    missing_cves: Optional[list[str]] = None
    calculated_at: datetime


# --- DeployHistory ---


class DeployHistoryRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    cumulative_patch_id: UUID
    server_id: UUID
    action: DeployAction
    status: DeployStatus
    started_at: Optional[datetime] = None
    finished_at: Optional[datetime] = None
    logs: Optional[str] = None
    created_at: datetime


# --- Dashboard ---


class DashboardStats(BaseModel):
    total_cves: int
    critical_cves: int
    cves_without_patch: int
    total_patches: int
    successful_patches: int
    failed_patches: int
    total_servers: int
    vulnerable_servers: int
    fleet_coverage_pct: float
    recent_activities: list[dict[str, Any]]
