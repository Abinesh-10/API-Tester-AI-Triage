import { authHeaders } from "../auth";
import { joinUrl, probe } from "../httpClient";
import type { Check, CheckResult, RawFinding, ScanContext } from "./types";

const isSuccess = (s: number) => s >= 200 && s < 300;

// Replays each route that SHOULD require auth without the Authorization header
// and compares to the authenticated baseline. A finding is raised only when the
// authenticated call succeeds AND the unauthenticated call also returns
// comparable data — i.e. the protection is genuinely absent.
export const brokenAuthCheck: Check = {
  id: "broken_auth",
  async run(ctx: ScanContext): Promise<CheckResult> {
    const { target, tokens } = ctx;
    const authRequired = target.endpoints.filter((e) => e.requiresAuth);

    if (authRequired.length === 0) {
      return { findings: [], log: { status: "skipped", message: "no auth-required endpoints configured" } };
    }
    if (!tokens.a) {
      return {
        findings: [],
        log: { status: "skipped", message: "no auth token (login failed) — cannot establish baseline" },
      };
    }

    const findings: RawFinding[] = [];
    for (const ep of authRequired) {
      const url = joinUrl(target.base_url, ep.path);

      // Authenticated baseline.
      const baseline = await probe(url, { method: ep.method, headers: authHeaders(tokens.a, target.auth) });
      if (!isSuccess(baseline.response.status)) continue; // route not actually returning data with auth

      // Unauthenticated replay (same request, no Authorization header).
      const unauth = await probe(url, { method: ep.method });

      const bothSucceed = isSuccess(unauth.response.status);
      const baseLen = baseline.response.body.length;
      const unauthLen = unauth.response.body.length;
      // "Comparable data" = unauth body is at least 60% the size of the
      // authenticated body (not just an empty 200 / error page).
      const comparable = baseLen > 0 && unauthLen >= baseLen * 0.6;

      if (bothSucceed && comparable) {
        findings.push({
          check_id: "broken_auth",
          title: `Authentication not enforced on ${ep.path}`,
          base_severity: ep.sensitive ? "critical" : "high",
          endpoint: `${ep.method} ${ep.path}`,
          detail: `Authenticated request returned HTTP ${baseline.response.status} (${baseLen} bytes); the same request with no Authorization header returned HTTP ${unauth.response.status} (${unauthLen} bytes) with comparable data. The route does not enforce authentication.`,
          evidence: unauth, // the unauthenticated exchange is the proof
        });
      }
    }

    return {
      findings,
      log: { status: "ran", message: `replayed ${authRequired.length} protected route(s) without auth` },
    };
  },
};
