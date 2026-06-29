import type { Severity } from "../../types";
import { authHeaders } from "../auth";
import { joinUrl, probe } from "../httpClient";
import type { Check, CheckResult, RawFinding, ScanContext } from "./types";

interface HeaderIssue {
  text: string;
  severity: Severity;
}

// Audits real response headers. Each issue is derived from what the server
// actually returned — no assumptions about headers we didn't observe.
function evaluate(
  headers: Record<string, string>,
  sensitive: boolean
): HeaderIssue[] {
  const issues: HeaderIssue[] = [];
  const has = (name: string) => name.toLowerCase() in lower(headers);
  const get = (name: string) => lower(headers)[name.toLowerCase()];

  if (!has("x-content-type-options")) {
    issues.push({ text: "Missing X-Content-Type-Options: nosniff", severity: "low" });
  }
  if (!has("content-security-policy")) {
    issues.push({ text: "Missing Content-Security-Policy", severity: "medium" });
  }
  if (!has("x-frame-options") && !(get("content-security-policy") ?? "").includes("frame-ancestors")) {
    issues.push({ text: "Missing X-Frame-Options / frame-ancestors", severity: "low" });
  }
  if (!has("strict-transport-security")) {
    issues.push({ text: "Missing Strict-Transport-Security", severity: "low" });
  }

  const acao = get("access-control-allow-origin");
  if (acao === "*") {
    issues.push({
      text: "Access-Control-Allow-Origin: * " + (sensitive ? "on a sensitive route" : ""),
      severity: sensitive ? "high" : "medium",
    });
  }
  return issues;
}

function lower(h: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(h)) out[k.toLowerCase()] = v;
  return out;
}

const ORDER: Severity[] = ["critical", "high", "medium", "low", "info"];
function highest(issues: HeaderIssue[]): Severity {
  for (const s of ORDER) if (issues.some((i) => i.severity === s)) return s;
  return "info";
}

export const securityHeadersCheck: Check = {
  id: "security_headers",
  async run(ctx: ScanContext): Promise<CheckResult> {
    const findings: RawFinding[] = [];
    const { target, tokens } = ctx;

    for (const ep of target.endpoints) {
      const url = joinUrl(target.base_url, ep.path);
      const headers: Record<string, string> = {};
      if (ep.requiresAuth && tokens.a) Object.assign(headers, authHeaders(tokens.a, target.auth));

      const evidence = await probe(url, { method: ep.method, headers });
      if (evidence.response.status === 0) continue; // transport failure, not a header finding

      const issues = evaluate(evidence.response.headers, !!ep.sensitive);
      if (issues.length === 0) continue;

      findings.push({
        check_id: "security_headers",
        title: `Missing/weak security headers on ${ep.path}`,
        base_severity: highest(issues),
        endpoint: `${ep.method} ${ep.path}`,
        detail: issues.map((i) => `${i.text} (${i.severity})`).join("; "),
        evidence,
      });
    }

    return {
      findings,
      log: { status: "ran", message: `audited ${target.endpoints.length} endpoint(s)` },
    };
  },
};
