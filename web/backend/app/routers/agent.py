from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models import HealthStatus, Server, ServerGroup
from app.schemas import AgentReport, AgentReportResponse

router = APIRouter(prefix="/agent", tags=["Agent"])


@router.post("/report", response_model=AgentReportResponse)
async def receive_agent_report(
    body: AgentReport,
    db: AsyncSession = Depends(get_db),
) -> AgentReportResponse:
    """Receive a report from a livepatch agent running on a managed server."""
    result = await db.execute(select(Server).where(Server.hostname == body.hostname))
    server = result.scalar_one_or_none()

    now = datetime.utcnow()

    if server is None:
        server = Server(
            hostname=body.hostname,
            ip=body.ip,
            kernel_version=body.kernel_version,
            server_group=ServerGroup.canary,
            health_status=HealthStatus.healthy,
            last_seen=now,
            reported_at=now,
            agent_version=body.agent_version,
            installed_kernels=body.installed_kernels,
            active_livepatch_module=body.active_livepatch_module,
            active_livepatch_sha256=body.active_livepatch_sha256,
            active_livepatch_cves=body.active_livepatch_cves,
            uptime_seconds=body.uptime_seconds,
            memory_available_mb=body.memory_available_mb,
            load_average=body.load_average,
        )
        db.add(server)
        await db.commit()
        await db.refresh(server)

        from app.services.matching_engine import MatchingEngine
        engine = MatchingEngine(db)
        await engine.recalculate_for_server(server.id)

        return AgentReportResponse(
            server_id=server.id,
            status="created",
            message=f"Server {body.hostname} registered",
        )

    server.ip = body.ip or server.ip
    server.kernel_version = body.kernel_version
    server.last_seen = now
    server.reported_at = now
    server.health_status = HealthStatus.healthy
    server.agent_version = body.agent_version
    server.installed_kernels = body.installed_kernels
    server.active_livepatch_module = body.active_livepatch_module
    server.active_livepatch_sha256 = body.active_livepatch_sha256
    server.active_livepatch_cves = body.active_livepatch_cves
    server.uptime_seconds = body.uptime_seconds
    server.memory_available_mb = body.memory_available_mb
    server.load_average = body.load_average

    await db.commit()
    await db.refresh(server)

    from app.services.matching_engine import MatchingEngine
    engine = MatchingEngine(db)
    await engine.recalculate_for_server(server.id)

    return AgentReportResponse(
        server_id=server.id,
        status="updated",
        message=f"Server {body.hostname} updated",
    )
