import logging

from celery import shared_task

from app.database import SyncSessionLocal

logger = logging.getLogger(__name__)


@shared_task(name="monitor_tasks.sync_cves", queue="default")
def sync_cves() -> dict:
    """Fetch latest kernel CVEs from Ubuntu Security Notices and NVD."""
    from app.services.cve_monitor import CVEMonitorService

    db = SyncSessionLocal()
    try:
        monitor = CVEMonitorService(db)
        new_cves = monitor.fetch_and_store()
        return {"new_cves": new_cves}
    except Exception:
        logger.exception("CVE sync failed")
        return {"new_cves": 0, "error": "sync failed"}
    finally:
        db.close()


@shared_task(name="monitor_tasks.recalculate_eligibility", queue="default")
def recalculate_eligibility(patch_id: str | None = None) -> dict:
    """Recalculate server-patch eligibility. If patch_id given, only for that patch."""
    import asyncio
    from app.database import AsyncSessionLocal
    from app.services.matching_engine import MatchingEngine

    async def _run():
        async with AsyncSessionLocal() as db:
            engine = MatchingEngine(db)
            if patch_id:
                count = await engine.recalculate_for_patch(patch_id)
                return {"patch_id": patch_id, "eligible_servers": count}
            else:
                count = await engine.recalculate_all()
                return {"total_eligible": count}

    try:
        loop = asyncio.new_event_loop()
        result = loop.run_until_complete(_run())
        loop.close()
        return result
    except Exception:
        logger.exception("Eligibility recalculation failed")
        return {"error": "recalculation failed"}


@shared_task(name="monitor_tasks.health_check_servers", queue="default")
def health_check_servers() -> dict:
    """Ping all registered servers and update health status."""
    import subprocess
    from app.models import HealthStatus, Server

    db = SyncSessionLocal()
    try:
        servers = db.query(Server).all()
        updated = 0
        for server in servers:
            target = server.ip or server.hostname
            if not target:
                continue
            result = subprocess.run(
                ["ping", "-c", "1", "-W", "2", target],
                capture_output=True,
                timeout=5,
            )
            if result.returncode == 0:
                server.health_status = HealthStatus.healthy
            else:
                server.health_status = HealthStatus.unreachable
            updated += 1
        db.commit()
        return {"checked": updated}
    except Exception:
        logger.exception("Health check failed")
        return {"checked": 0, "error": "health check failed"}
    finally:
        db.close()
