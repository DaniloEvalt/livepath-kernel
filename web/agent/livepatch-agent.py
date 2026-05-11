#!/usr/bin/env python3
"""
Livepatch Agent — lightweight data collector for managed servers.

Runs via cron every 5 minutes, collects system info and reports to the
Livepatch Manager backend via HTTP POST.

Usage:
    python3 livepatch-agent.py --server-url http://livepatch-manager:8008
"""

import argparse
import hashlib
import json
import os
import platform
import re
import subprocess
import sys
import urllib.request
import urllib.error

AGENT_VERSION = "1.0.0"


def run_cmd(cmd: list[str], timeout: int = 10) -> str:
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        return result.stdout.strip()
    except (subprocess.TimeoutExpired, FileNotFoundError, OSError):
        return ""


def get_kernel_version() -> str:
    return platform.release()


def get_hostname() -> str:
    return platform.node()


def get_ip() -> str | None:
    output = run_cmd(["hostname", "-I"])
    if output:
        return output.split()[0]
    return None


def get_installed_kernels() -> list[str]:
    output = run_cmd(["dpkg", "-l"])
    kernels = []
    for line in output.splitlines():
        if "linux-image-" in line and line.startswith("ii"):
            parts = line.split()
            if len(parts) >= 2:
                pkg = parts[1]
                ver = pkg.replace("linux-image-", "")
                if ver and not ver.startswith("generic"):
                    kernels.append(ver)
    return sorted(set(kernels))


def get_active_livepatch() -> dict:
    """Read livepatch info from sysfs and kpatch list."""
    info: dict = {"module": None, "sha256": None, "cves": []}

    livepatch_dirs = []
    sysfs_base = "/sys/kernel/livepatch"
    if os.path.isdir(sysfs_base):
        for entry in os.listdir(sysfs_base):
            full = os.path.join(sysfs_base, entry)
            if os.path.isdir(full):
                enabled_path = os.path.join(full, "enabled")
                if os.path.exists(enabled_path):
                    with open(enabled_path) as f:
                        if f.read().strip() == "1":
                            livepatch_dirs.append(entry)

    if livepatch_dirs:
        info["module"] = livepatch_dirs[0]

    kpatch_output = run_cmd(["kpatch", "list"])
    if kpatch_output:
        for line in kpatch_output.splitlines():
            line = line.strip()
            if line and not line.startswith("Loaded") and not line.startswith("Installed"):
                if "enabled" in line.lower():
                    parts = line.split()
                    if parts:
                        info["module"] = parts[0]

    if info["module"]:
        module_paths = [
            f"/lib/modules/{get_kernel_version()}/extra/kpatch/{info['module']}.ko",
            f"/var/lib/kpatch/{get_kernel_version()}/{info['module']}.ko",
        ]
        for path in module_paths:
            if os.path.exists(path):
                with open(path, "rb") as f:
                    info["sha256"] = hashlib.sha256(f.read()).hexdigest()
                break

        cve_pattern = re.compile(r"CVE-\d{4}-\d{4,}")
        module_name = info["module"] or ""
        cves_found = cve_pattern.findall(module_name)
        dmesg = run_cmd(["dmesg"])
        cves_found.extend(cve_pattern.findall(dmesg))
        info["cves"] = sorted(set(cves_found))

    return info


def get_uptime_seconds() -> int | None:
    try:
        with open("/proc/uptime") as f:
            return int(float(f.read().split()[0]))
    except (OSError, ValueError):
        return None


def get_memory_available_mb() -> int | None:
    try:
        with open("/proc/meminfo") as f:
            for line in f:
                if line.startswith("MemAvailable:"):
                    kb = int(line.split()[1])
                    return kb // 1024
    except (OSError, ValueError):
        pass
    return None


def get_load_average() -> float | None:
    try:
        return os.getloadavg()[0]
    except OSError:
        return None


def collect_report() -> dict:
    livepatch = get_active_livepatch()
    return {
        "hostname": get_hostname(),
        "ip": get_ip(),
        "kernel_version": get_kernel_version(),
        "agent_version": AGENT_VERSION,
        "installed_kernels": get_installed_kernels(),
        "active_livepatch_module": livepatch["module"],
        "active_livepatch_sha256": livepatch["sha256"],
        "active_livepatch_cves": livepatch["cves"],
        "uptime_seconds": get_uptime_seconds(),
        "memory_available_mb": get_memory_available_mb(),
        "load_average": get_load_average(),
    }


def send_report(server_url: str, report: dict) -> bool:
    url = f"{server_url.rstrip('/')}/api/v1/agent/report"
    data = json.dumps(report).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            body = json.loads(resp.read().decode())
            print(f"[agent] Report sent OK: {body.get('message', 'ok')}")
            return True
    except urllib.error.HTTPError as e:
        print(f"[agent] HTTP error {e.code}: {e.read().decode()}", file=sys.stderr)
    except urllib.error.URLError as e:
        print(f"[agent] Connection error: {e.reason}", file=sys.stderr)
    except Exception as e:
        print(f"[agent] Error: {e}", file=sys.stderr)
    return False


def main():
    parser = argparse.ArgumentParser(description="Livepatch Agent")
    parser.add_argument(
        "--server-url",
        required=True,
        help="URL of the Livepatch Manager backend (e.g. http://livepatch-manager:8008)",
    )
    parser.add_argument("--dry-run", action="store_true", help="Collect and print report without sending")
    args = parser.parse_args()

    report = collect_report()

    if args.dry_run:
        print(json.dumps(report, indent=2, default=str))
        return

    success = send_report(args.server_url, report)
    sys.exit(0 if success else 1)


if __name__ == "__main__":
    main()
