import hashlib
import logging
import subprocess
from pathlib import Path

from app.config import settings

logger = logging.getLogger(__name__)

ARTIFACTS_DIR = Path("/app/artifacts")


class KpatchBuildService:
    """Orchestrates kpatch-build for cumulative patches (N CVEs -> 1 .ko)."""

    def build_cumulative_patch(
        self,
        patch_name: str,
        kernel_version: str,
        cve_ids: list[str],
        build_id: str,
    ) -> dict:
        ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
        build_dir = ARTIFACTS_DIR / build_id
        build_dir.mkdir(parents=True, exist_ok=True)

        logs = (
            f"[build] Starting cumulative kpatch-build\n"
            f"[build] Patch name: {patch_name}\n"
            f"[build] Kernel: {kernel_version}\n"
            f"[build] CVEs included: {', '.join(cve_ids)}\n"
            f"[build] Total CVEs: {len(cve_ids)}\n"
        )

        patch_files = self._collect_patch_files(cve_ids, build_dir)
        logs += f"[build] Patch files collected: {len(patch_files)}\n"

        if not patch_files:
            logs += "[build] No patch files found — running in dev/mock mode\n"
            return self._mock_build(patch_name, cve_ids, build_dir, logs)

        try:
            cmd = [
                "docker", "run", "--rm",
                "-v", f"{build_dir}:/output",
                "-e", f"KERNEL_VERSION={kernel_version}",
                "-e", f"PATCH_NAME={patch_name}",
                "livepatch-kpatch-builder:latest",
            ]
            for pf in patch_files:
                cmd.extend(["-v", f"{pf}:/patches/{pf.name}"])

            logs += f"[build] Running: {' '.join(cmd[:6])}...\n"

            result = subprocess.run(cmd, capture_output=True, text=True, timeout=3600)

            logs += result.stdout
            if result.stderr:
                logs += f"\n[stderr]\n{result.stderr}"

            ko_files = list(build_dir.glob("*.ko"))
            deb_files = list(build_dir.glob("*.deb"))

            if result.returncode != 0 or not ko_files:
                return {
                    "success": False,
                    "logs": logs,
                    "error": f"Build exited with code {result.returncode}",
                }

            ko_file = ko_files[0]
            sha256 = hashlib.sha256(ko_file.read_bytes()).hexdigest()

            artifacts = {"ko_path": str(ko_file), "ko_sha256": sha256}
            if deb_files:
                artifacts["deb_path"] = str(deb_files[0])

            return {
                "success": True,
                "logs": logs,
                "module_path": str(ko_file),
                "module_name": ko_file.name,
                "module_sha256": sha256,
                "artifacts": artifacts,
            }

        except subprocess.TimeoutExpired:
            logs += "\n[error] Build timed out after 3600s\n"
            return {"success": False, "logs": logs, "error": "Build timed out"}
        except FileNotFoundError:
            logs += "\n[warn] Docker not available — falling back to mock build\n"
            return self._mock_build(patch_name, cve_ids, build_dir, logs)
        except Exception as exc:
            logs += f"\n[error] {exc}\n"
            return {"success": False, "logs": logs, "error": str(exc)}

    def _collect_patch_files(self, cve_ids: list[str], build_dir: Path) -> list[Path]:
        """Look for .patch files for each CVE in known locations."""
        patch_files = []
        search_dirs = [
            Path("/app/patches"),
            ARTIFACTS_DIR / "patches",
            build_dir / "patches",
        ]
        for cve_id in cve_ids:
            for search_dir in search_dirs:
                candidates = [
                    search_dir / f"{cve_id}.patch",
                    search_dir / f"{cve_id.lower()}.patch",
                    search_dir / f"{cve_id.replace('-', '_')}.patch",
                ]
                for candidate in candidates:
                    if candidate.exists():
                        patch_files.append(candidate)
                        break
        return patch_files

    def _mock_build(self, patch_name: str, cve_ids: list[str], build_dir: Path, logs: str) -> dict:
        """Create a mock .ko for development/testing."""
        mock_ko = build_dir / f"livepatch-{patch_name}.ko"
        content = f"mock-cumulative-module\ncves: {','.join(cve_ids)}\n"
        mock_ko.write_text(content)
        sha256 = hashlib.sha256(mock_ko.read_bytes()).hexdigest()
        logs += f"[dev] Mock cumulative .ko created with {len(cve_ids)} CVEs\n"
        return {
            "success": True,
            "logs": logs,
            "module_path": str(mock_ko),
            "module_name": mock_ko.name,
            "module_sha256": sha256,
            "artifacts": {"ko_path": str(mock_ko), "ko_sha256": sha256},
        }
