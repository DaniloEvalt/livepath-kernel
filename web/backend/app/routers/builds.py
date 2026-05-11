from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import Build, BuildStatus
from app.schemas import BuildList, BuildRead
from app.tasks.build_tasks import run_build

router = APIRouter(prefix="/builds", tags=["Builds"])


@router.get("", response_model=list[BuildList])
async def list_builds(
    db: AsyncSession = Depends(get_db),
    status_filter: BuildStatus | None = Query(None, alias="status"),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
) -> list[BuildList]:
    stmt = select(Build).order_by(Build.created_at.desc())
    if status_filter is not None:
        stmt = stmt.where(Build.status == status_filter)
    stmt = stmt.offset(skip).limit(limit)
    result = await db.execute(stmt)
    rows = result.scalars().all()
    return [BuildList.model_validate(r) for r in rows]


@router.get("/queue/status")
async def queue_status(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    active_row = await db.execute(
        select(Build)
        .where(Build.status == BuildStatus.building)
        .order_by(Build.started_at.asc().nulls_last(), Build.created_at.asc())
        .limit(1)
    )
    active = active_row.scalar_one_or_none()
    active_payload = BuildRead.model_validate(active) if active is not None else None

    queued_rows = await db.execute(
        select(Build)
        .where(Build.status == BuildStatus.queued)
        .order_by(Build.queue_position.asc().nulls_last(), Build.created_at.asc())
    )
    queued_builds = queued_rows.scalars().all()
    queued_payload = [BuildRead.model_validate(b) for b in queued_builds]

    return {
        "active": active_payload,
        "queued": queued_payload,
        "queue_length": len(queued_payload),
    }


@router.get("/{build_id}", response_model=BuildRead)
async def get_build(build_id: UUID, db: AsyncSession = Depends(get_db)) -> BuildRead:
    build = await db.get(Build, build_id)
    if build is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Build not found")
    return BuildRead.model_validate(build)


@router.post("/{build_id}/retry", response_model=BuildRead)
async def retry_build(build_id: UUID, db: AsyncSession = Depends(get_db)) -> BuildRead:
    build = await db.get(Build, build_id)
    if build is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Build not found")
    if build.status != BuildStatus.failed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only failed builds can be retried",
        )

    build.status = BuildStatus.queued
    build.finished_at = None
    await db.commit()
    await db.refresh(build)

    run_build.delay(str(build.id))
    return BuildRead.model_validate(build)
