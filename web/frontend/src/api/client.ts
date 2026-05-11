const API_BASE = "/api/v1";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...options?.headers },
    ...options,
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(error.detail || `HTTP ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  // Dashboard
  getDashboardStats: () => request<DashboardStats>("/dashboard/stats"),

  // CVEs
  listCVEs: (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return request<CVEListItem[]>(`/cves${qs}`);
  },
  getCVE: (id: string) => request<CVEDetail>(`/cves/${id}`),
  syncCVEs: () =>
    request<{ status: string; task_id: string; message: string }>("/cves/sync", {
      method: "POST",
    }),
  syncSeverities: () =>
    request<SeveritySyncStatus>("/cves/sync/severities", { method: "POST" }),
  getSeveritySyncStatus: () =>
    request<SeveritySyncStatus>("/cves/sync/severities/status"),

  // Cumulative Patches
  listPatches: (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return request<CumulativePatchListItem[]>(`/patches${qs}`);
  },
  getPatch: (id: string) => request<CumulativePatchDetail>(`/patches/${id}`),
  createCumulativePatch: (data: CreateCumulativePatchData) =>
    request<CumulativePatchDetail>("/patches", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  triggerBuild: (patchId: string) =>
    request<BuildItem>(`/patches/${patchId}/build`, { method: "POST" }),

  // Builds
  listBuilds: (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return request<BuildItem[]>(`/builds${qs}`);
  },
  getBuild: (id: string) => request<BuildItem>(`/builds/${id}`),
  getQueueStatus: () => request<QueueStatus>("/builds/queue/status"),
  retryBuild: (id: string) =>
    request<BuildItem>(`/builds/${id}/retry`, { method: "POST" }),

  // Fleet
  listServers: (params?: Record<string, string>) => {
    const qs = params ? "?" + new URLSearchParams(params).toString() : "";
    return request<ServerListItem[]>(`/fleet/servers${qs}`);
  },
  getServer: (id: string) => request<ServerDetail>(`/fleet/servers/${id}`),
  createServer: (data: ServerCreateData) =>
    request<ServerDetail>("/fleet/servers", {
      method: "POST",
      body: JSON.stringify(data),
    }),
};

// Types
export interface DashboardStats {
  total_cves: number;
  critical_cves: number;
  cves_without_patch: number;
  total_patches: number;
  successful_patches: number;
  failed_patches: number;
  total_servers: number;
  vulnerable_servers: number;
  fleet_coverage_pct: number;
  recent_activities: ActivityItem[];
}

export interface ActivityItem {
  id: string;
  cumulative_patch_id: string;
  status: string;
  trigger: string;
  created_at: string;
}

export interface CVEListItem {
  id: string;
  cve_id: string;
  title: string | null;
  severity: string;
  status: string;
  published_at: string | null;
  updated_at: string;
}

export interface CVEDetail extends CVEListItem {
  description: string | null;
  source_url: string | null;
  patch_urls: string[] | null;
  references: Record<string, string>[] | null;
  affected_kernel_versions: string[] | null;
  created_at: string;
}

export interface CVEBrief {
  id: string;
  cve_id: string;
  severity: string;
  title: string | null;
}

export interface CumulativePatchListItem {
  id: string;
  name: string;
  kernel_version: string;
  build_status: string;
  validation_status: string;
  cve_count: number;
  created_at: string;
  updated_at: string;
}

export interface CumulativePatchDetail {
  id: string;
  name: string;
  kernel_version: string;
  module_name: string | null;
  module_sha256: string | null;
  build_status: string;
  validation_status: string;
  deb_package_path: string | null;
  created_at: string;
  updated_at: string;
  cves: CVEBrief[];
  builds: BuildItem[];
  eligible_server_count: number;
}

export interface CreateCumulativePatchData {
  name: string;
  kernel_version: string;
  cve_ids: string[];
}

export interface BuildItem {
  id: string;
  cumulative_patch_id: string;
  status: string;
  queue_position: number | null;
  started_at: string | null;
  finished_at: string | null;
  logs: string | null;
  artifacts: Record<string, unknown> | null;
  trigger: string;
  created_at: string;
}

export interface QueueStatus {
  active: BuildItem | null;
  queued: BuildItem[];
  queue_length: number;
}

export interface ServerListItem {
  id: string;
  hostname: string;
  ip: string | null;
  kernel_version: string | null;
  group: string;
  health_status: string;
  active_livepatch_module: string | null;
  last_seen: string | null;
  reported_at: string | null;
}

export interface EligibilityItem {
  id: string;
  server_id: string;
  cumulative_patch_id: string;
  is_eligible: boolean;
  reason: string | null;
  missing_cves: string[] | null;
  calculated_at: string;
}

export interface ServerDetail extends ServerListItem {
  agent_version: string | null;
  installed_kernels: string[] | null;
  active_livepatch_sha256: string | null;
  active_livepatch_cves: string[] | null;
  uptime_seconds: number | null;
  memory_available_mb: number | null;
  load_average: number | null;
  reported_at: string | null;
  created_at: string;
  updated_at: string;
  deploy_histories: DeployHistoryItem[];
  eligibilities: EligibilityItem[];
}

export interface DeployHistoryItem {
  id: string;
  cumulative_patch_id: string;
  server_id: string;
  action: string;
  status: string;
  started_at: string | null;
  finished_at: string | null;
  logs: string | null;
  created_at: string;
}

export interface ServerCreateData {
  hostname: string;
  ip?: string;
  kernel_version?: string;
  group: string;
}

export interface SeveritySyncStatus {
  status: string;
  message: string;
  progress: number;
  total: number;
  updated: number;
  errors?: number;
}
