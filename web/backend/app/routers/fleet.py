from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models import DeployHistory, HealthStatus, Server, ServerGroup, ServerPatchEligibility
from app.schemas import DeployHistoryRead, EligibilityRead, ServerCreate, ServerList, ServerRead

router = APIRouter(prefix="/fleet", tags=["Fleet"])


class ServerReadWithDetails(ServerRead):
    model_config = ConfigDict(from_attributes=True)
    deploy_histories: list[DeployHistoryRead] = Field(default_factory=list)
    eligibilities: list[EligibilityRead] = Field(default_factory=list)


@router.get("/servers", response_model=list[ServerList])
async def list_servers(
    db: AsyncSession = Depends(get_db),
    group: ServerGroup | None = Query(None, description="Server group"),
    health_status: HealthStatus | None = Query(None),
    kernel_version: str | None = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
) -> list[ServerList]:
    stmt = select(Server).order_by(Server.hostname.asc())
    if group is not None:
        stmt = stmt.where(Server.server_group == group)
    if health_status is not None:
        stmt = stmt.where(Server.health_status == health_status)
    if kernel_version:
        stmt = stmt.where(Server.kernel_version == kernel_version)
    stmt = stmt.offset(skip).limit(limit)
    result = await db.execute(stmt)
    rows = result.scalars().all()
    return [ServerList.model_validate(r) for r in rows]


@router.get("/servers/{server_id}", response_model=ServerReadWithDetails)
async def get_server(server_id: UUID, db: AsyncSession = Depends(get_db)) -> ServerReadWithDetails:
    stmt = (
        select(Server)
        .options(selectinload(Server.deploy_histories), selectinload(Server.eligibilities))
        .where(Server.id == server_id)
    )
    result = await db.execute(stmt)
    server = result.scalar_one_or_none()
    if server is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Server not found")

    histories = sorted(server.deploy_histories, key=lambda h: h.created_at, reverse=True)
    base = ServerRead.model_validate(server)
    return ServerReadWithDetails(
        **base.model_dump(),
        deploy_histories=[DeployHistoryRead.model_validate(h) for h in histories],
        eligibilities=[EligibilityRead.model_validate(e) for e in server.eligibilities],
    )


@router.post("/servers", response_model=ServerRead, status_code=status.HTTP_201_CREATED)
async def create_server(body: ServerCreate, db: AsyncSession = Depends(get_db)) -> ServerRead:
    server = Server(**body.model_dump())
    db.add(server)
    await db.commit()
    await db.refresh(server)
    return ServerRead.model_validate(server)


@router.put("/servers/{server_id}", response_model=ServerRead)
async def update_server(
    server_id: UUID, body: ServerCreate, db: AsyncSession = Depends(get_db)
) -> ServerRead:
    server = await db.get(Server, server_id)
    if server is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Server not found")
    for key, value in body.model_dump().items():
        setattr(server, key, value)
    await db.commit()
    await db.refresh(server)
    return ServerRead.model_validate(server)


@router.delete("/servers/{server_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_server(server_id: UUID, db: AsyncSession = Depends(get_db)) -> None:
    server = await db.get(Server, server_id)
    if server is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Server not found")
    await db.execute(delete(ServerPatchEligibility).where(ServerPatchEligibility.server_id == server_id))
    await db.execute(delete(DeployHistory).where(DeployHistory.server_id == server_id))
    await db.execute(delete(Server).where(Server.id == server_id))
    await db.commit()


@router.get("/servers/{server_id}/deploys", response_model=list[DeployHistoryRead])
async def list_server_deploys(
    server_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> list[DeployHistoryRead]:
    server = await db.get(Server, server_id)
    if server is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Server not found")
    result = await db.execute(
        select(DeployHistory)
        .where(DeployHistory.server_id == server_id)
        .order_by(DeployHistory.created_at.desc())
    )
    rows = result.scalars().all()
    return [DeployHistoryRead.model_validate(r) for r in rows]


@router.get("/servers/{server_id}/eligibility", response_model=list[EligibilityRead])
async def list_server_eligibility(
    server_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> list[EligibilityRead]:
    server = await db.get(Server, server_id)
    if server is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Server not found")
    result = await db.execute(
        select(ServerPatchEligibility)
        .where(ServerPatchEligibility.server_id == server_id)
        .order_by(ServerPatchEligibility.calculated_at.desc())
    )
    rows = result.scalars().all()
    return [EligibilityRead.model_validate(r) for r in rows]
