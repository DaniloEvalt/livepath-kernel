from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import (
    Build,
    BuildStatus,
    CumulativePatch,
    CVE,
    Server,
    ServerPatchEligibility,
    Severity,
    cumulative_patch_cves,
)
from app.schemas import DashboardStats

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/stats", response_model=DashboardStats)
async def get_dashboard_stats(db: AsyncSession = Depends(get_db)) -> DashboardStats:
    total_cves = await db.scalar(select(func.count(CVE.id))) or 0
    critical_cves = await db.scalar(
        select(func.count(CVE.id)).where(CVE.severity == Severity.critical)
    ) or 0

    # CVEs that are not included in any successful cumulative patch
    cves_in_successful_patches = select(cumulative_patch_cves.c.cve_id).join(
        CumulativePatch,
        CumulativePatch.id == cumulative_patch_cves.c.cumulative_patch_id,
    ).where(CumulativePatch.build_status == BuildStatus.success).distinct()

    cves_without_patch = await db.scalar(
        select(func.count(CVE.id)).where(CVE.id.not_in(cves_in_successful_patches))
    ) or 0

    total_patches = await db.scalar(select(func.count(CumulativePatch.id))) or 0
    successful_patches = await db.scalar(
        select(func.count(CumulativePatch.id)).where(CumulativePatch.build_status == BuildStatus.success)
    ) or 0
    failed_patches = await db.scalar(
        select(func.count(CumulativePatch.id)).where(CumulativePatch.build_status == BuildStatus.failed)
    ) or 0

    total_servers = await db.scalar(select(func.count(Server.id))) or 0

    # Vulnerable servers = servers that have at least one eligible patch
    vulnerable_servers_result = await db.execute(
        select(ServerPatchEligibility.server_id)
        .where(ServerPatchEligibility.is_eligible == True)
        .distinct()
    )
    vulnerable_servers = len(vulnerable_servers_result.scalars().all())

    if total_servers == 0:
        fleet_coverage_pct = 0.0
    else:
        servers_with_active_patch = await db.scalar(
            select(func.count(Server.id)).where(Server.active_livepatch_module.is_not(None))
        ) or 0
        fleet_coverage_pct = round(servers_with_active_patch / total_servers * 100.0, 2)

    recent_builds_result = await db.execute(
        select(Build).order_by(Build.created_at.desc()).limit(10)
    )
    recent_builds = recent_builds_result.scalars().all()
    recent_activities: list[dict[str, Any]] = [
        {
            "id": str(b.id),
            "cumulative_patch_id": str(b.cumulative_patch_id),
            "status": b.status.value,
            "trigger": b.build_trigger.value,
            "created_at": b.created_at.isoformat(),
        }
        for b in recent_builds
    ]

    return DashboardStats(
        total_cves=total_cves,
        critical_cves=critical_cves,
        cves_without_patch=cves_without_patch,
        total_patches=total_patches,
        successful_patches=successful_patches,
        failed_patches=failed_patches,
        total_servers=total_servers,
        vulnerable_servers=vulnerable_servers,
        fleet_coverage_pct=fleet_coverage_pct,
        recent_activities=recent_activities,
    )
