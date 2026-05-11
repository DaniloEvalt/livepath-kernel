from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models import (
    Build,
    BuildStatus,
    BuildTriggerKind,
    CumulativePatch,
    CVE,
    DeployHistory,
    ServerPatchEligibility,
    ValidationStatus,
    cumulative_patch_cves,
)
from app.schemas import (
    BuildRead,
    CumulativePatchCreate,
    CumulativePatchDetail,
    CumulativePatchList,
    CumulativePatchRead,
    CVEBrief,
)
from app.tasks.build_tasks import run_build

router = APIRouter(prefix="/patches", tags=["Patches"])


@router.get("", response_model=list[CumulativePatchList])
async def list_patches(
    db: AsyncSession = Depends(get_db),
    build_status: BuildStatus | None = Query(None),
    validation_status: ValidationStatus | None = Query(None),
    kernel_version: str | None = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
) -> list[CumulativePatchList]:
    stmt = select(CumulativePatch).options(selectinload(CumulativePatch.cves)).order_by(CumulativePatch.created_at.desc())
    if build_status is not None:
        stmt = stmt.where(CumulativePatch.build_status == build_status)
    if validation_status is not None:
        stmt = stmt.where(CumulativePatch.validation_status == validation_status)
    if kernel_version:
        stmt = stmt.where(CumulativePatch.kernel_version == kernel_version)
    stmt = stmt.offset(skip).limit(limit)
    result = await db.execute(stmt)
    rows = result.scalars().all()
    items = []
    for r in rows:
        data = CumulativePatchList.model_validate(r)
        data.cve_count = len(r.cves)
        items.append(data)
    return items


@router.get("/{patch_id}", response_model=CumulativePatchDetail)
async def get_patch(patch_id: UUID, db: AsyncSession = Depends(get_db)) -> CumulativePatchDetail:
    stmt = (
        select(CumulativePatch)
        .options(selectinload(CumulativePatch.cves), selectinload(CumulativePatch.builds))
        .where(CumulativePatch.id == patch_id)
    )
    result = await db.execute(stmt)
    cpatch = result.scalar_one_or_none()
    if cpatch is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patch not found")

    eligible_count = await db.scalar(
        select(func.count(ServerPatchEligibility.id)).where(
            ServerPatchEligibility.cumulative_patch_id == patch_id,
            ServerPatchEligibility.is_eligible == True,
        )
    ) or 0

    base = CumulativePatchRead.model_validate(cpatch)
    builds = [BuildRead.model_validate(b) for b in cpatch.builds]

    return CumulativePatchDetail(
        **base.model_dump(),
        builds=builds,
        eligible_server_count=eligible_count,
    )


@router.post("", response_model=CumulativePatchRead, status_code=status.HTTP_201_CREATED)
async def create_cumulative_patch(
    body: CumulativePatchCreate,
    db: AsyncSession = Depends(get_db),
) -> CumulativePatchRead:
    """Create a new cumulative patch bundling multiple CVEs."""
    cve_result = await db.execute(select(CVE).where(CVE.id.in_(body.cve_ids)))
    cves = cve_result.scalars().all()
    if len(cves) != len(body.cve_ids):
        found_ids = {c.id for c in cves}
        missing = [str(uid) for uid in body.cve_ids if uid not in found_ids]
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"CVEs not found: {', '.join(missing)}",
        )

    cpatch = CumulativePatch(
        name=body.name,
        kernel_version=body.kernel_version,
        build_status=BuildStatus.queued,
        validation_status=ValidationStatus.pending,
    )
    cpatch.cves = list(cves)
    db.add(cpatch)
    await db.commit()
    await db.refresh(cpatch)

    stmt = select(CumulativePatch).options(selectinload(CumulativePatch.cves)).where(CumulativePatch.id == cpatch.id)
    result = await db.execute(stmt)
    cpatch = result.scalar_one()

    return CumulativePatchRead.model_validate(cpatch)


@router.post("/{patch_id}/build", response_model=BuildRead, status_code=status.HTTP_201_CREATED)
async def trigger_build(patch_id: UUID, db: AsyncSession = Depends(get_db)) -> BuildRead:
    """Trigger a build for an existing cumulative patch."""
    cpatch = await db.get(CumulativePatch, patch_id)
    if cpatch is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patch not found")

    build = Build(
        cumulative_patch_id=cpatch.id,
        status=BuildStatus.queued,
        build_trigger=BuildTriggerKind.manual,
    )
    db.add(build)
    cpatch.build_status = BuildStatus.queued
    cpatch.validation_status = ValidationStatus.pending
    await db.commit()
    await db.refresh(build)

    run_build.delay(str(build.id))
    return BuildRead.model_validate(build)


@router.delete("/{patch_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_patch(patch_id: UUID, db: AsyncSession = Depends(get_db)) -> None:
    cpatch = await db.get(CumulativePatch, patch_id)
    if cpatch is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Patch not found")

    await db.execute(delete(ServerPatchEligibility).where(ServerPatchEligibility.cumulative_patch_id == patch_id))
    await db.execute(delete(DeployHistory).where(DeployHistory.cumulative_patch_id == patch_id))
    await db.execute(delete(Build).where(Build.cumulative_patch_id == patch_id))
    await db.execute(delete(cumulative_patch_cves).where(cumulative_patch_cves.c.cumulative_patch_id == patch_id))
    await db.execute(delete(CumulativePatch).where(CumulativePatch.id == patch_id))
    await db.commit()
