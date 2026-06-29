// Shared domain types for the scanner.

export type Severity = "critical" | "high" | "medium" | "low" | "info";

export type CheckId =
  | "broken_auth"
  | "idor"
  | "verbose_error"
  | "security_headers"
  | "jwt_weakness";

// An endpoint the engine knows how to probe.
export interface EndpointSpec {
  method: string; // GET, POST, ...
  path: string; // e.g. /rest/user/whoami
  // Whether this endpoint is expected to require authentication. Drives the
  // broken-auth check (we only flag a bypass on routes that should be protected).
  requiresAuth?: boolean;
  // Sensitive routes get a stricter security-header audit (e.g. CORS wildcard).
  sensitive?: boolean;
  // Optional sample JSON body used by the verbose-error check as a basis to mutate.
  sampleBody?: unknown;
}

// Optional auth configuration so the engine can obtain real tokens.
export interface AuthConfig {
  // Path that accepts a login and returns a token (JSON).
  loginPath: string;
  // Path that registers an account (used to auto-provision test accounts).
  registerPath?: string;
  // Dot-path into the login JSON response where the bearer token lives.
  tokenJsonPath: string; // e.g. "authentication.token"
  // Some targets read the session from a cookie rather than (or in addition to)
  // the Authorization header. When set, the token is also sent as this cookie.
  tokenCookieName?: string; // e.g. "token" for OWASP Juice Shop
  // Two real test accounts used for the IDOR check.
  userA: { email: string; password: string };
  userB: { email: string; password: string };
}

// Describes how to perform a real IDOR test without guessing identifiers:
// read User B's own resource id from an identity endpoint, then attempt to read
// that same resource with User A's token.
export interface IdorConfig {
  // Endpoint that returns the caller's own identity (GET), e.g. /rest/user/whoami
  selfPath: string;
  // Dot-path into that response where the resource id lives, e.g. "user.id"
  selfIdJsonPath: string;
  // Templated resource endpoint with a {id} placeholder, e.g. /api/Users/{id}
  resourceTemplate: string;
}

export interface TargetConfig {
  id: string;
  name: string;
  base_url: string;
  endpoints: EndpointSpec[];
  auth: AuthConfig | null;
  idor: IdorConfig | null;
  created_at: string;
}

// Exact captured HTTP exchange — this is the evidence.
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
    body: string; // possibly truncated; see bodyTruncated
    bodyTruncated: boolean;
    timeMs: number;
  };
}

export interface Finding {
  id: string;
  scan_id: string;
  check_id: CheckId;
  title: string;
  // Severity assigned by the rules in the check itself (a deterministic baseline).
  // The triage layer may add reasoning but does not overwrite this field.
  base_severity: Severity;
  endpoint: string; // "METHOD path"
  // Short factual description of what the check observed (no LLM text).
  detail: string;
  evidence: HttpEvidence;
  created_at: string;
}

export interface Triage {
  finding_id: string;
  severity: Severity; // LLM-assessed severity
  reasoning: string;
  risk_explanation: string;
  remediation: string;
  model: string;
  created_at: string;
}

export type ScanStatus = "queued" | "running" | "completed" | "failed";

export interface Scan {
  id: string;
  target_id: string;
  status: ScanStatus;
  // Per-check execution log: ran / skipped (with reason) / errored. Lets the UI
  // show honestly which checks executed instead of implying coverage.
  check_log: CheckLogEntry[];
  started_at: string;
  finished_at: string | null;
  error: string | null;
}

export interface CheckLogEntry {
  check_id: CheckId;
  status: "ran" | "skipped" | "error";
  message: string; // e.g. "skipped: no auth configured" or "ran: 12 endpoints"
  findings_count: number;
}
