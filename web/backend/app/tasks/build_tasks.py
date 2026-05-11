import logging
from datetime import datetime

from celery import shared_task

from app.database import SyncSessionLocal
from app.models import Build, BuildStatus, CumulativePatch, ValidationStatus

logger = logging.getLogger(__name__)


@shared_task(name="build_tasks.run_build", bind=True, max_retries=2, queue="builds")
def run_build(self, build_id: str) -> dict:
    """Execute the full build + validation pipeline for a cumulative patch."""
    from app.services.build_service import KpatchBuildService
    from app.services.validation_service import ValidationService

    db = SyncSessionLocal()
    try:
        build = db.query(Build).filter(Build.id == build_id).first()
        if not build:
            logger.error("Build %s not found", build_id)
            return {"status": "error", "detail": "Build not found"}

        cpatch = db.query(CumulativePatch).filter(CumulativePatch.id == build.cumulative_patch_id).first()
        if not cpatch:
            logger.error("CumulativePatch not found for build %s", build_id)
            return {"status": "error", "detail": "CumulativePatch not found"}

        build.status = BuildStatus.building
        build.started_at = datetime.utcnow()
        cpatch.build_status = BuildStatus.building
        db.commit()

        cve_ids = [cve.cve_id for cve in cpatch.cves]
        logger.info("Building cumulative patch %s with %d CVEs", cpatch.name, len(cve_ids))

        builder = KpatchBuildService()
        build_result = builder.build_cumulative_patch(
            patch_name=cpatch.name,
            kernel_version=cpatch.kernel_version,
            cve_ids=cve_ids,
            build_id=build_id,
        )

        build.logs = (build.logs or "") + build_result.get("logs", "")

        if not build_result.get("success"):
            build.status = BuildStatus.failed
            build.finished_at = datetime.utcnow()
            cpatch.build_status = BuildStatus.failed
            db.commit()
            return {"status": "failed", "detail": build_result.get("error", "")}

        build.artifacts = build_result.get("artifacts", {})
        cpatch.module_name = build_result.get("module_name")
        cpatch.module_sha256 = build_result.get("module_sha256")
        db.commit()

        build.status = BuildStatus.validating
        cpatch.build_status = BuildStatus.validating
        db.commit()

        validator = ValidationService()
        validation_result = validator.validate_patch(
            module_path=build_result.get("module_path", ""),
            kernel_version=cpatch.kernel_version,
        )

        build.logs = (build.logs or "") + "\n--- VALIDATION ---\n" + validation_result.get("logs", "")
        cpatch.validation_status = ValidationStatus(validation_result.get("validation_status", "failed"))

        if validation_result.get("success"):
            build.status = BuildStatus.success
            cpatch.build_status = BuildStatus.success
        else:
            build.status = BuildStatus.failed
            cpatch.build_status = BuildStatus.failed

        build.finished_at = datetime.utcnow()
        db.commit()

        if cpatch.build_status == BuildStatus.success:
            _trigger_eligibility_recalc(str(cpatch.id))

        return {
            "status": build.status.value,
            "validation_status": cpatch.validation_status.value,
        }

    except Exception as exc:
        logger.exception("Build %s failed with exception", build_id)
        try:
            build = db.query(Build).filter(Build.id == build_id).first()
            if build:
                build.status = BuildStatus.failed
                build.finished_at = datetime.utcnow()
                build.logs = (build.logs or "") + f"\n--- EXCEPTION ---\n{exc}"
                cpatch = db.query(CumulativePatch).filter(
                    CumulativePatch.id == build.cumulative_patch_id
                ).first()
                if cpatch:
                    cpatch.build_status = BuildStatus.failed
                db.commit()
        except Exception:
            logger.exception("Failed to update build status after error")
        raise self.retry(exc=exc, countdown=60)
    finally:
        db.close()


def _trigger_eligibility_recalc(patch_id: str) -> None:
    """Trigger async eligibility recalculation after a successful build."""
    try:
        from app.tasks.monitor_tasks import recalculate_eligibility
        recalculate_eligibility.delay(patch_id)
    except Exception:
        logger.warning("Could not trigger eligibility recalculation for patch %s", patch_id)
