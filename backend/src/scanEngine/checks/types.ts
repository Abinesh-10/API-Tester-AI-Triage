import type { CheckId, HttpEvidence, Severity, TargetConfig } from "../../types";

// A finding before it has a DB id — produced by a check from real evidence.
export interface RawFinding {
  check_id: CheckId;
  title: string;
  base_severity: Severity;
  endpoint: string;
  detail: string;
  evidence: HttpEvidence;
}

export interface CheckRunLog {
  status: "ran" | "skipped" | "error";
  message: string;
}

export interface CheckResult {
  findings: RawFinding[];
  log: CheckRunLog;
}

// Tokens obtained by the auth-provisioning step. Null when login was not
// possible — checks that need them must SKIP, never fabricate.
export interface AuthTokens {
  a: string | null;
  b: string | null;
}

export interface ScanContext {
  target: TargetConfig;
  tokens: AuthTokens;
}

export interface Check {
  id: CheckId;
  run(ctx: ScanContext): Promise<CheckResult>;
}
