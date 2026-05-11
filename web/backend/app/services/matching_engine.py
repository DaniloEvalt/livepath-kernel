"""
Matching Engine — determines which servers are eligible for which cumulative patches.

Eligibility logic:
1. Server kernel_version must match the patch kernel_version
2. The patch must be in 'success' build_status
3. The patch must cover CVEs that the server is NOT already patched against
"""

from __future__ import annotations

import logging
from datetime import datetime
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models import (
    BuildStatus,
    CumulativePatch,
    CVE,
    Server,
    ServerPatchEligibility,
    cumulative_patch_cves,
)

logger = logging.getLogger(__name__)


class MatchingEngine:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def recalculate_for_server(self, server_id: UUID) -> int:
        """Recalculate eligibility for a single server against all successful patches."""
        server = await self.db.get(Server, server_id)
        if not server or not server.kernel_version:
            return 0

        result = await self.db.execute(
            select(CumulativePatch)
            .options(selectinload(CumulativePatch.cves))
            .where(
                CumulativePatch.build_status == BuildStatus.success,
                CumulativePatch.kernel_version == server.kernel_version,
            )
        )
        patches = result.scalars().all()

        await self.db.execute(
            delete(ServerPatchEligibility).where(ServerPatchEligibility.server_id == server_id)
        )

        count = 0
        server_patched_cves = set(server.active_livepatch_cves or [])

        for patch in patches:
            patch_cve_ids = {cve.cve_id for cve in patch.cves}
            missing_cves = patch_cve_ids - server_patched_cves

            if patch.module_sha256 and patch.module_sha256 == server.active_livepatch_sha256:
                eligibility = ServerPatchEligibility(
                    server_id=server_id,
                    cumulative_patch_id=patch.id,
                    is_eligible=False,
                    reason="Already running this exact patch",
                    missing_cves=[],
                    calculated_at=datetime.utcnow(),
                )
            elif not missing_cves:
                eligibility = ServerPatchEligibility(
                    server_id=server_id,
                    cumulative_patch_id=patch.id,
                    is_eligible=False,
                    reason="All CVEs already patched on this server",
                    missing_cves=[],
                    calculated_at=datetime.utcnow(),
                )
            else:
                eligibility = ServerPatchEligibility(
                    server_id=server_id,
                    cumulative_patch_id=patch.id,
                    is_eligible=True,
                    reason=f"Patch covers {len(missing_cves)} unpatched CVE(s)",
                    missing_cves=sorted(missing_cves),
                    calculated_at=datetime.utcnow(),
                )
                count += 1

            self.db.add(eligibility)

        await self.db.commit()
        return count

    async def recalculate_for_patch(self, patch_id: UUID) -> int:
        """Recalculate eligibility for all servers against a specific patch."""
        result = await self.db.execute(
            select(CumulativePatch)
            .options(selectinload(CumulativePatch.cves))
            .where(CumulativePatch.id == patch_id)
        )
        patch = result.scalar_one_or_none()
        if not patch or patch.build_status != BuildStatus.success:
            return 0

        await self.db.execute(
            delete(ServerPatchEligibility).where(ServerPatchEligibility.cumulative_patch_id == patch_id)
        )

        servers_result = await self.db.execute(
            select(Server).where(Server.kernel_version == patch.kernel_version)
        )
        servers = servers_result.scalars().all()

        patch_cve_ids = {cve.cve_id for cve in patch.cves}
        count = 0

        for server in servers:
            server_patched_cves = set(server.active_livepatch_cves or [])
            missing_cves = patch_cve_ids - server_patched_cves

            if patch.module_sha256 and patch.module_sha256 == server.active_livepatch_sha256:
                eligibility = ServerPatchEligibility(
                    server_id=server.id,
                    cumulative_patch_id=patch.id,
                    is_eligible=False,
                    reason="Already running this exact patch",
                    missing_cves=[],
                    calculated_at=datetime.utcnow(),
                )
            elif not missing_cves:
                eligibility = ServerPatchEligibility(
                    server_id=server.id,
                    cumulative_patch_id=patch.id,
                    is_eligible=False,
                    reason="All CVEs already patched",
                    missing_cves=[],
                    calculated_at=datetime.utcnow(),
                )
            else:
                eligibility = ServerPatchEligibility(
                    server_id=server.id,
                    cumulative_patch_id=patch.id,
                    is_eligible=True,
                    reason=f"Patch covers {len(missing_cves)} unpatched CVE(s)",
                    missing_cves=sorted(missing_cves),
                    calculated_at=datetime.utcnow(),
                )
                count += 1

            self.db.add(eligibility)

        await self.db.commit()
        return count

    async def recalculate_all(self) -> int:
        """Full recalculation of all eligibility records."""
        await self.db.execute(delete(ServerPatchEligibility))

        result = await self.db.execute(
            select(CumulativePatch)
            .options(selectinload(CumulativePatch.cves))
            .where(CumulativePatch.build_status == BuildStatus.success)
        )
        patches = result.scalars().all()

        servers_result = await self.db.execute(select(Server).where(Server.kernel_version.is_not(None)))
        servers = servers_result.scalars().all()

        total = 0
        for patch in patches:
            patch_cve_ids = {cve.cve_id for cve in patch.cves}
            matching_servers = [s for s in servers if s.kernel_version == patch.kernel_version]

            for server in matching_servers:
                server_patched_cves = set(server.active_livepatch_cves or [])
                missing_cves = patch_cve_ids - server_patched_cves

                is_eligible = bool(missing_cves) and (
                    not patch.module_sha256 or patch.module_sha256 != server.active_livepatch_sha256
                )

                reason = ""
                if not is_eligible:
                    if patch.module_sha256 == server.active_livepatch_sha256:
                        reason = "Already running this exact patch"
                    else:
                        reason = "All CVEs already patched"
                else:
                    reason = f"Patch covers {len(missing_cves)} unpatched CVE(s)"
                    total += 1

                self.db.add(ServerPatchEligibility(
                    server_id=server.id,
                    cumulative_patch_id=patch.id,
                    is_eligible=is_eligible,
                    reason=reason,
                    missing_cves=sorted(missing_cves) if missing_cves else [],
                    calculated_at=datetime.utcnow(),
                ))

        await self.db.commit()
        return total

    async def get_vulnerable_server_count(self) -> int:
        """Count servers that have at least one eligible (unpatched) patch."""
        result = await self.db.execute(
            select(ServerPatchEligibility.server_id)
            .where(ServerPatchEligibility.is_eligible == True)
            .distinct()
        )
        return len(result.scalars().all())

    async def get_eligible_servers_for_patch(self, patch_id: UUID) -> int:
        """Count eligible servers for a specific patch."""
        from sqlalchemy import func
        count = await self.db.scalar(
            select(func.count(ServerPatchEligibility.id)).where(
                ServerPatchEligibility.cumulative_patch_id == patch_id,
                ServerPatchEligibility.is_eligible == True,
            )
        )
        return count or 0
