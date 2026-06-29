import type { HttpEvidence, Severity } from "../../types";
import { authHeaders } from "../auth";
import { joinUrl, probe } from "../httpClient";
import type { Check, CheckResult, RawFinding, ScanContext } from "./types";

// Patterns that indicate a response leaked internal detail. Matched against the
// REAL response body returned to a malformed request.
const LEAK_PATTERNS: { name: string; re: RegExp; severity: Severity }[] = [
  { name: "SQL fragment / SQLite error", re: /(SQLITE_ERROR|SQL syntax|SequelizeDatabaseError|near \".*\": syntax error|ER_PARSE_ERROR)/i, severity: "high" },
  { name: "Stack trace", re: /(\bat\s+[\w.$]+\s+\(.*:\d+:\d+\)|Traceback \(most recent call last\)|\bat .*\.js:\d+)/i, severity: "high" },
  { name: "Internal file path", re: /([A-Za-z]:\\[^"'\s]+|\/(?:home|usr|var|app|opt)\/[^"'\s]+\.(?:js|ts|py|rb))/i, severity: "medium" },
  { name: "Framework error dump", re: /(ValidationError|TypeError:|ReferenceError:|Cannot read propert(y|ies) of)/i, severity: "medium" },
];

function buildMalformedPayloads(sampleBody: unknown): { label: string; body: string }[] {
  const payloads: { label: string; body: string }[] = [];
  // 1. Broken JSON.
  payloads.push({ label: "broken JSON", body: '{"comment": "' });
  // 2. Oversized string.
  payloads.push({
    label: "oversized string field",
    body: JSON.stringify({ comment: "A".repeat(50000), rating: 3 }),
  });
  // 3. Wrong types, mutated from the sample body when present.
  if (sampleBody && typeof sampleBody === "object") {
    const mutated: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(sampleBody as Record<string, unknown>)) {
      mutated[k] = typeof v === "number" ? { nested: [] } : 999999;
    }
    payloads.push({ label: "wrong field types", body: JSON.stringify(mutated) });
  } else {
    payloads.push({ label: "wrong field types", body: JSON.stringify({ rating: { x: 1 } }) });
  }
  return payloads;
}

function detectLeak(evidence: HttpEvidence) {
  for (const p of LEAK_PATTERNS) {
    if (p.re.test(evidence.response.body)) return p;
  }
  return null;
}

export const verboseErrorCheck: Check = {
  id: "verbose_error",
  async run(ctx: ScanContext): Promise<CheckResult> {
    const findings: RawFinding[] = [];
    const { target, tokens } = ctx;
    let probes = 0;

    for (const ep of target.endpoints) {
      const url = joinUrl(target.base_url, ep.path);
      const baseHeaders: Record<string, string> = { "content-type": "application/json" };
      if (ep.requiresAuth && tokens.a) Object.assign(baseHeaders, authHeaders(tokens.a, target.auth));

      const payloads = buildMalformedPayloads(ep.sampleBody);
      for (const payload of payloads) {
        // POST endpoints get the malformed body; GET endpoints get a malformed
        // query string instead so the probe is still meaningful.
        const isGet = ep.method.toUpperCase() === "GET";
        const evidence = isGet
          ? await probe(`${url}?q=${encodeURIComponent("')\"<<" + payload.label)}`, {
              method: "GET",
              headers: baseHeaders,
            })
          : await probe(url, { method: ep.method, headers: baseHeaders, body: payload.body });
        probes++;

        const leak = detectLeak(evidence);
        if (leak) {
          findings.push({
            check_id: "verbose_error",
            title: `${leak.name} leaked on ${ep.path}`,
            base_severity: leak.severity,
            endpoint: `${ep.method} ${ep.path}`,
            detail: `Malformed input (${payload.label}) returned HTTP ${evidence.response.status} whose body matched the "${leak.name}" pattern, leaking internal detail.`,
            evidence,
          });
          break; // one finding per endpoint is enough
        }
      }
    }

    return {
      findings,
      log: { status: "ran", message: `sent ${probes} malformed probe(s)` },
    };
  },
};
