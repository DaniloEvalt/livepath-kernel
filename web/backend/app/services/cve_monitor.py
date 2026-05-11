import logging
import re
import time
from datetime import datetime

import feedparser
import httpx

from app.models import CVE, CVEStatus, Severity

logger = logging.getLogger(__name__)

USN_FEED_URL = "https://ubuntu.com/security/notices/rss.xml"
NVD_CVE_URL = "https://services.nvd.nist.gov/rest/json/cves/2.0"

KERNEL_KEYWORDS = ["linux-image", "linux-kernel", "kernel", "linux-headers"]

NVD_SEVERITY_MAP = {
    "CRITICAL": Severity.critical,
    "HIGH": Severity.high,
    "MEDIUM": Severity.medium,
    "LOW": Severity.low,
}


class CVEMonitorService:
    """Fetches kernel-related CVEs from Ubuntu Security Notices with NVD severity lookup."""

    def __init__(self, db_session):
        self.db = db_session
        self._severity_cache: dict[str, Severity] = {}

    def fetch_and_store(self) -> int:
        new_count = 0
        try:
            new_count += self._fetch_usn()
        except Exception:
            logger.exception("USN fetch failed")
        return new_count

    def _fetch_usn(self) -> int:
        feed = feedparser.parse(USN_FEED_URL)
        new_count = 0

        existing_ids = {
            row[0] for row in self.db.query(CVE.cve_id).all()
        }
        seen_in_batch: set[str] = set()
        pending_cves: list[tuple[str, dict]] = []

        for entry in feed.entries:
            title = entry.get("title", "")
            summary = entry.get("summary", "")
            link = entry.get("link", "")

            is_kernel = any(
                kw in title.lower() or kw in summary.lower()
                for kw in KERNEL_KEYWORDS
            )
            if not is_kernel:
                continue

            cve_ids = self._extract_cve_ids(summary)
            if not cve_ids:
                cve_ids = self._extract_cve_ids(title)

            published = None
            if hasattr(entry, "published_parsed") and entry.published_parsed:
                published = datetime(*entry.published_parsed[:6])

            for cve_id in cve_ids:
                if cve_id in existing_ids or cve_id in seen_in_batch:
                    continue
                seen_in_batch.add(cve_id)
                pending_cves.append((cve_id, {
                    "title": f"{cve_id} - {title}"[:512],
                    "description": summary[:4000] if summary else None,
                    "published_at": published,
                    "source_url": link,
                    "patch_urls": [link] if link else [],
                    "references": [{"usn": link}],
                }))

        if not pending_cves:
            logger.info("CVE sync: no new CVEs found")
            return 0

        logger.info("CVE sync: %d new CVEs to process, fetching severities from NVD...", len(pending_cves))

        cve_ids_to_lookup = [cid for cid, _ in pending_cves]
        severities = self._fetch_severities_batch(cve_ids_to_lookup)

        for cve_id, data in pending_cves:
            severity = severities.get(cve_id, Severity.unknown)
            cve = CVE(
                cve_id=cve_id,
                severity=severity,
                status=CVEStatus.new,
                **data,
            )
            self.db.add(cve)
            new_count += 1

            if new_count % 100 == 0:
                self.db.flush()

        self.db.commit()
        logger.info("CVE sync complete: %d new CVEs inserted", new_count)
        return new_count

    def _fetch_severities_batch(self, cve_ids: list[str]) -> dict[str, Severity]:
        """Fetch severity from NVD for a list of CVE IDs.
        Uses individual lookups with rate limiting (NVD allows ~5 req/30s without API key)."""
        result: dict[str, Severity] = {}

        with httpx.Client(timeout=10) as client:
            for i, cve_id in enumerate(cve_ids):
                if cve_id in self._severity_cache:
                    result[cve_id] = self._severity_cache[cve_id]
                    continue

                try:
                    resp = client.get(NVD_CVE_URL, params={"cveId": cve_id})
                    if resp.status_code == 200:
                        data = resp.json()
                        severity = self._parse_nvd_severity(data)
                        result[cve_id] = severity
                        self._severity_cache[cve_id] = severity
                    elif resp.status_code == 403:
                        logger.warning("NVD rate limited at CVE %d/%d, using unknown for remaining", i, len(cve_ids))
                        break
                    else:
                        logger.debug("NVD returned %d for %s", resp.status_code, cve_id)
                except Exception:
                    logger.debug("NVD lookup failed for %s", cve_id, exc_info=True)

                if (i + 1) % 5 == 0:
                    time.sleep(6)

        return result

    def _parse_nvd_severity(self, nvd_data: dict) -> Severity:
        """Extract the highest severity from NVD CVSS metrics."""
        try:
            vulns = nvd_data.get("vulnerabilities", [])
            if not vulns:
                return Severity.unknown

            metrics = vulns[0].get("cve", {}).get("metrics", {})

            for metric_key in ("cvssMetricV31", "cvssMetricV30", "cvssMetricV2"):
                entries = metrics.get(metric_key, [])
                for entry in entries:
                    cvss = entry.get("cvssData", {})
                    base_severity = cvss.get("baseSeverity", "").upper()
                    if base_severity in NVD_SEVERITY_MAP:
                        return NVD_SEVERITY_MAP[base_severity]

        except Exception:
            logger.debug("Failed to parse NVD severity", exc_info=True)

        return Severity.unknown

    def _extract_cve_ids(self, text: str) -> list[str]:
        return sorted(set(re.findall(r"CVE-\d{4}-\d{4,}", text)))
