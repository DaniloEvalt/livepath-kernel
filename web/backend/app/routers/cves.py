from __future__ import annotations

import logging
import threading
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db, SyncSessionLocal
from app.models import CVE, CVEStatus, Severity, cumulative_patch_cves
from app.schemas import CVECreate, CVEList, CVERead

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/cves", tags=["CVEs"])

_severity_sync_state: dict = {"running": False, "progress": 0, "total": 0, "updated": 0, "errors": 0, "message": ""}


@router.post("/sync", status_code=status.HTTP_200_OK)
async def sync_cves():
    """Trigger CVE synchronization from Ubuntu Security Notices.
    Tries Celery first; falls back to synchronous execution in a thread if Redis is unavailable."""
    import asyncio

    try:
        from app.tasks.monitor_tasks import sync_cves as sync_task
        task = sync_task.delay()
        return {"status": "queued", "task_id": task.id, "message": "Sincronizacao enfileirada no Celery"}
    except Exception as celery_err:
        logger.warning("Celery unavailable (%s), running sync in thread", celery_err)

    def _do_sync() -> dict:
        from app.services.cve_monitor import CVEMonitorService
        db = SyncSessionLocal()
        try:
            monitor = CVEMonitorService(db)
            new_count = monitor.fetch_and_store()
            return {
                "status": "completed",
                "task_id": None,
                "message": f"Sincronizacao direta concluida: {new_count} novas CVEs encontradas",
                "new_cves": new_count,
            }
        finally:
            db.close()

    try:
        return await asyncio.to_thread(_do_sync)
    except Exception as exc:
        logger.exception("CVE sync failed")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao sincronizar CVEs: {exc}",
        )


def _run_severity_sync():
    """Background worker that fetches NVD severity for all CVEs.
    Commits in batches so partial progress is visible immediately."""
    import time
    import httpx

    NVD_CVE_URL = "https://services.nvd.nist.gov/rest/json/cves/2.0"
    NVD_MAP = {"CRITICAL": "critical", "HIGH": "high", "MEDIUM": "medium", "LOW": "low"}

    state = _severity_sync_state
    db = SyncSessionLocal()
    try:
        cves = db.query(CVE).all()
        state["total"] = len(cves)
        state["progress"] = 0
        state["updated"] = 0
        state["errors"] = 0

        with httpx.Client(timeout=10) as client:
            for i, cve in enumerate(cves):
                try:
                    resp = client.get(NVD_CVE_URL, params={"cveId": cve.cve_id})
                    if resp.status_code == 200:
                        data = resp.json()
                        vulns = data.get("vulnerabilities", [])
                        if vulns:
                            metrics = vulns[0].get("cve", {}).get("metrics", {})
                            for mk in ("cvssMetricV31", "cvssMetricV30", "cvssMetricV2"):
                                entries = metrics.get(mk, [])
                                for entry in entries:
                                    bs = entry.get("cvssData", {}).get("baseSeverity", "").upper()
                                    if bs in NVD_MAP:
                                        new_sev = Severity(NVD_MAP[bs])
                                        if cve.severity != new_sev:
                                            cve.severity = new_sev
                                            state["updated"] += 1
                                        break
                                else:
                                    continue
                                break
                    elif resp.status_code == 403:
                        logger.warning("NVD rate limited at request %d, pausing 30s", i)
                        time.sleep(30)
                        continue
                except Exception:
                    state["errors"] += 1

                state["progress"] = i + 1

                if (i + 1) % 50 == 0:
                    db.commit()
                    logger.info("Severity sync progress: %d/%d (updated=%d)", i + 1, len(cves), state["updated"])

                if (i + 1) % 5 == 0:
                    time.sleep(6)

        db.commit()
        state["message"] = f"Concluido: {state['updated']} de {len(cves)} severidades atualizadas ({state['errors']} erros)"
        logger.info("Severity sync finished: %s", state["message"])
    except Exception:
        logger.exception("Severity sync failed")
        state["message"] = "Erro durante a sincronizacao de severidades"
    finally:
        state["running"] = False
        db.close()


@router.post("/sync/severities", status_code=status.HTTP_200_OK)
async def sync_severities():
    """Start NVD severity sync in background. Returns immediately."""
    if _severity_sync_state["running"]:
        p = _severity_sync_state["progress"]
        t = _severity_sync_state["total"]
        return {
            "status": "running",
            "message": f"Ja em execucao: {p}/{t} CVEs processadas",
            "progress": p,
            "total": t,
            "updated": _severity_sync_state["updated"],
        }

    _severity_sync_state["running"] = True
    _severity_sync_state["message"] = "Iniciando sincronizacao..."
    thread = threading.Thread(target=_run_severity_sync, daemon=True)
    thread.start()

    return {
        "status": "started",
        "message": "Sincronizacao de severidades iniciada em background. Acompanhe o progresso.",
        "progress": 0,
        "total": 0,
        "updated": 0,
    }


@router.get("/sync/severities/status", status_code=status.HTTP_200_OK)
async def sync_severities_status():
    """Poll the progress of the severity sync background task."""
    state = _severity_sync_state
    return {
        "status": "running" if state["running"] else "completed",
        "message": state["message"],
        "progress": state["progress"],
        "total": state["total"],
        "updated": state["updated"],
        "errors": state["errors"],
    }


@router.get("", response_model=list[CVEList])
async def list_cves(
    db: AsyncSession = Depends(get_db),
    severity: Severity | None = Query(None),
    cve_status: CVEStatus | None = Query(None, alias="status", description="CVE workflow status"),
    search: str | None = Query(None, description="Filter cve_id contains"),
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
) -> list[CVEList]:
    stmt = select(CVE).order_by(CVE.updated_at.desc())
    if severity is not None:
        stmt = stmt.where(CVE.severity == severity)
    if cve_status is not None:
        stmt = stmt.where(CVE.status == cve_status)
    if search:
        stmt = stmt.where(CVE.cve_id.ilike(f"%{search}%"))
    stmt = stmt.offset(skip).limit(limit)
    result = await db.execute(stmt)
    rows = result.scalars().all()
    return [CVEList.model_validate(r) for r in rows]


@router.get("/{cve_id}", response_model=CVERead)
async def get_cve(cve_id: UUID, db: AsyncSession = Depends(get_db)) -> CVERead:
    cve = await db.get(CVE, cve_id)
    if cve is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="CVE not found")
    return CVERead.model_validate(cve)


@router.post("", response_model=CVERead, status_code=status.HTTP_201_CREATED)
async def create_cve(body: CVECreate, db: AsyncSession = Depends(get_db)) -> CVERead:
    cve = CVE(**body.model_dump())
    db.add(cve)
    await db.commit()
    await db.refresh(cve)
    return CVERead.model_validate(cve)


@router.put("/{cve_id}", response_model=CVERead)
async def update_cve(cve_id: UUID, body: CVECreate, db: AsyncSession = Depends(get_db)) -> CVERead:
    cve = await db.get(CVE, cve_id)
    if cve is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="CVE not found")
    for key, value in body.model_dump().items():
        setattr(cve, key, value)
    await db.commit()
    await db.refresh(cve)
    return CVERead.model_validate(cve)


@router.delete("/{cve_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_cve(cve_id: UUID, db: AsyncSession = Depends(get_db)) -> None:
    cve = await db.get(CVE, cve_id)
    if cve is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="CVE not found")
    await db.execute(delete(cumulative_patch_cves).where(cumulative_patch_cves.c.cve_id == cve_id))
    await db.execute(delete(CVE).where(CVE.id == cve_id))
    await db.commit()
