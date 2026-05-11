from __future__ import annotations

import uuid
from datetime import datetime
from enum import Enum as PyEnum
from typing import List, Optional

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Enum,
    ForeignKey,
    Integer,
    JSON,
    String,
    Table,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Severity(str, PyEnum):
    critical = "critical"
    high = "high"
    medium = "medium"
    low = "low"
    unknown = "unknown"


class CVEStatus(str, PyEnum):
    new = "new"
    analyzing = "analyzing"
    patch_available = "patch_available"
    patch_applied = "patch_applied"
    ignored = "ignored"


class BuildStatus(str, PyEnum):
    queued = "queued"
    building = "building"
    validating = "validating"
    success = "success"
    failed = "failed"


class ValidationStatus(str, PyEnum):
    pending = "pending"
    smoke_pass = "smoke_pass"
    functional_pass = "functional_pass"
    stress_pass = "stress_pass"
    all_pass = "all_pass"
    failed = "failed"


class ServerGroup(str, PyEnum):
    canary = "canary"
    early_adopters = "early_adopters"
    production_wave1 = "production_wave1"
    production_wave2 = "production_wave2"
    production_final = "production_final"


class HealthStatus(str, PyEnum):
    healthy = "healthy"
    degraded = "degraded"
    unreachable = "unreachable"
    unknown = "unknown"


class DeployAction(str, PyEnum):
    apply = "apply"
    rollback = "rollback"


class DeployStatus(str, PyEnum):
    pending = "pending"
    in_progress = "in_progress"
    success = "success"
    failed = "failed"


class BuildTriggerKind(str, PyEnum):
    manual = "manual"
    auto = "auto"


# N:N association between CumulativePatch and CVE
cumulative_patch_cves = Table(
    "cumulative_patch_cves",
    Base.metadata,
    Column("cumulative_patch_id", Uuid(as_uuid=True), ForeignKey("cumulative_patches.id", ondelete="CASCADE"), primary_key=True),
    Column("cve_id", Uuid(as_uuid=True), ForeignKey("cves.id", ondelete="CASCADE"), primary_key=True),
)


class CVE(Base):
    __tablename__ = "cves"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    cve_id: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    title: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    severity: Mapped[Severity] = mapped_column(Enum(Severity), nullable=False, default=Severity.unknown)
    published_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=False), nullable=True)
    source_url: Mapped[Optional[str]] = mapped_column(String(2048), nullable=True)
    patch_urls: Mapped[Optional[dict | list]] = mapped_column(JSON, nullable=True)
    references: Mapped[Optional[dict | list]] = mapped_column("references", JSON, nullable=True)
    affected_kernel_versions: Mapped[Optional[list]] = mapped_column(JSON, nullable=True)
    status: Mapped[CVEStatus] = mapped_column(Enum(CVEStatus), nullable=False, default=CVEStatus.new)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=False), default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), default=datetime.utcnow, onupdate=datetime.utcnow
    )

    cumulative_patches: Mapped[List["CumulativePatch"]] = relationship(
        "CumulativePatch", secondary=cumulative_patch_cves, back_populates="cves"
    )


class CumulativePatch(Base):
    __tablename__ = "cumulative_patches"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(256), nullable=False, unique=True, index=True)
    kernel_version: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    module_name: Mapped[Optional[str]] = mapped_column(String(256), nullable=True)
    module_sha256: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    build_status: Mapped[BuildStatus] = mapped_column(
        Enum(BuildStatus), nullable=False, default=BuildStatus.queued
    )
    validation_status: Mapped[ValidationStatus] = mapped_column(
        Enum(ValidationStatus), nullable=False, default=ValidationStatus.pending
    )
    deb_package_path: Mapped[Optional[str]] = mapped_column(String(2048), nullable=True)
    patch_metadata: Mapped[Optional[dict | list]] = mapped_column("metadata", JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=False), default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), default=datetime.utcnow, onupdate=datetime.utcnow
    )

    cves: Mapped[List["CVE"]] = relationship(
        "CVE", secondary=cumulative_patch_cves, back_populates="cumulative_patches"
    )
    builds: Mapped[List["Build"]] = relationship("Build", back_populates="cumulative_patch")
    deploy_histories: Mapped[List["DeployHistory"]] = relationship("DeployHistory", back_populates="cumulative_patch")


class Build(Base):
    __tablename__ = "builds"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    cumulative_patch_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("cumulative_patches.id"), nullable=False, index=True
    )
    status: Mapped[BuildStatus] = mapped_column(Enum(BuildStatus), nullable=False, default=BuildStatus.queued)
    queue_position: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=False), nullable=True)
    finished_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=False), nullable=True)
    logs: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    artifacts: Mapped[Optional[dict | list]] = mapped_column(JSON, nullable=True)
    build_trigger: Mapped[BuildTriggerKind] = mapped_column(
        "trigger", Enum(BuildTriggerKind), nullable=False, default=BuildTriggerKind.manual
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=False), default=datetime.utcnow)

    cumulative_patch: Mapped["CumulativePatch"] = relationship("CumulativePatch", back_populates="builds")


class Server(Base):
    __tablename__ = "servers"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    hostname: Mapped[str] = mapped_column(String(256), unique=True, nullable=False, index=True)
    ip: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    kernel_version: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    server_group: Mapped[ServerGroup] = mapped_column(
        "group", Enum(ServerGroup), nullable=False, default=ServerGroup.canary
    )
    last_seen: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=False), nullable=True)
    health_status: Mapped[HealthStatus] = mapped_column(
        Enum(HealthStatus), nullable=False, default=HealthStatus.unknown
    )
    # Agent-reported fields
    agent_version: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    installed_kernels: Mapped[Optional[list]] = mapped_column(JSON, nullable=True)
    active_livepatch_module: Mapped[Optional[str]] = mapped_column(String(256), nullable=True)
    active_livepatch_sha256: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    active_livepatch_cves: Mapped[Optional[list]] = mapped_column(JSON, nullable=True)
    uptime_seconds: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    memory_available_mb: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    load_average: Mapped[Optional[float]] = mapped_column(nullable=True)
    reported_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=False), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=False), default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=False), default=datetime.utcnow, onupdate=datetime.utcnow
    )

    deploy_histories: Mapped[List["DeployHistory"]] = relationship("DeployHistory", back_populates="server")
    eligibilities: Mapped[List["ServerPatchEligibility"]] = relationship("ServerPatchEligibility", back_populates="server")


class DeployHistory(Base):
    __tablename__ = "deploy_history"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    cumulative_patch_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("cumulative_patches.id"), nullable=False, index=True
    )
    server_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("servers.id"), nullable=False, index=True)
    action: Mapped[DeployAction] = mapped_column(Enum(DeployAction), nullable=False)
    status: Mapped[DeployStatus] = mapped_column(Enum(DeployStatus), nullable=False, default=DeployStatus.pending)
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=False), nullable=True)
    finished_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=False), nullable=True)
    logs: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=False), default=datetime.utcnow)

    cumulative_patch: Mapped["CumulativePatch"] = relationship("CumulativePatch", back_populates="deploy_histories")
    server: Mapped["Server"] = relationship("Server", back_populates="deploy_histories")


class ServerPatchEligibility(Base):
    __tablename__ = "server_patch_eligibility"

    id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    server_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("servers.id"), nullable=False, index=True)
    cumulative_patch_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("cumulative_patches.id"), nullable=False, index=True
    )
    is_eligible: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    reason: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    missing_cves: Mapped[Optional[list]] = mapped_column(JSON, nullable=True)
    calculated_at: Mapped[datetime] = mapped_column(DateTime(timezone=False), default=datetime.utcnow)

    server: Mapped["Server"] = relationship("Server", back_populates="eligibilities")
    cumulative_patch: Mapped["CumulativePatch"] = relationship("CumulativePatch")
