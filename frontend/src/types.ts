export type Severity = "critical" | "high" | "medium" | "low" | "info";

export interface HttpEvidence {
  request: {
    method: string;
    url: string;
    headers: Record<string, string>;
    body: string | null;
  };
  response: {
    status: number;
    statusText: string;
    headers: Record<string, string>;
    body: string;
    bodyTruncated: boolean;
    timeMs: number;
  };
}

export interface Target {
  id: string;
  name: string;
  base_url: string;
  endpoints: { method: string; path: string; requiresAuth?: boolean; sensitive?: boolean }[];
  auth: unknown | null;
  idor: unknown | null;
  created_at: string;
  scan_count?: number;
}

export interface CheckLogEntry {
  check_id: string;
  status: "ran" | "skipped" | "error";
  message: string;
  findings_count: number;
}

export type ScanStatus = "queued" | "running" | "completed" | "failed";

export interface ScanSummary {
  id: string;
  status: ScanStatus;
  started_at: string;
  finished_at: string | null;
  error: string | null;
  target_name: string;
  base_url: string;
  findings_count: number;
  severity: Record<Severity, number>;
}

export interface Stats {
  targets: number;
  scans: number;
  findings: number;
  triaged: number;
  by_status: Record<ScanStatus, number>;
  severity: Record<Severity, number>;
}

export interface ScanDetail {
  id: string;
  target_id: string;
  status: ScanStatus;
  check_log: CheckLogEntry[];
  started_at: string;
  finished_at: string | null;
  error: string | null;
  target_name: string;
  base_url: string;
}

export interface Finding {
  id: string;
  scan_id: string;
  check_id: string;
  title: string;
  base_severity: Severity;
  endpoint: string;
  detail: string;
  evidence: HttpEvidence;
  created_at: string;
  triage_severity: Severity | null;
  reasoning: string | null;
  risk_explanation: string | null;
  remediation: string | null;
  triage_model: string | null;
  triage_created_at: string | null;
}
