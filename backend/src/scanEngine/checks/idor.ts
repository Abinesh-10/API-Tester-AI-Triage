import { authHeaders } from "../auth";
import { joinUrl, probe, readJsonPath } from "../httpClient";
import type { Check, CheckResult, RawFinding, ScanContext } from "./types";

const isSuccess = (s: number) => s >= 200 && s < 300;

// Real IDOR test: read User B's own resource id, then attempt to read that exact
// resource with User A's token. Flagged only if A receives B's data.
export const idorCheck: Check = {
  id: "idor",
  async run(ctx: ScanContext): Promise<CheckResult> {
    const { target, tokens } = ctx;

    if (!target.idor) {
      return { findings: [], log: { status: "skipped", message: "no IDOR configuration on target" } };
    }
    if (!tokens.a || !tokens.b) {
      return {
        findings: [],
        log: { status: "skipped", message: "need two logged-in test accounts; one or both logins failed" },
      };
    }

    const { selfPath, selfIdJsonPath, resourceTemplate } = target.idor;

    // 1. Discover User B's own resource id.
    const bWhoami = await probe(joinUrl(target.base_url, selfPath), {
      method: "GET",
      headers: authHeaders(tokens.b, target.auth),
    });
    let bId: string | null = null;
    try {
      const parsed = JSON.parse(bWhoami.response.body);
      const raw = readJsonPath(parsed, selfIdJsonPath);
      if (raw !== undefined && raw !== null) bId = String(raw);
    } catch {
      /* fall through to skip */
    }
    if (!bId) {
      return {
        findings: [],
        log: { status: "skipped", message: `could not read User B's id from ${selfPath} (${selfIdJsonPath})` },
      };
    }

    const resourceUrl = joinUrl(target.base_url, resourceTemplate.replace("{id}", bId));

    // 2. Baseline: B reads B's own resource.
    const bOwn = await probe(resourceUrl, { method: "GET", headers: authHeaders(tokens.b, target.auth) });

    // 3. Test: A attempts to read B's resource.
    const aAccess = await probe(resourceUrl, { method: "GET", headers: authHeaders(tokens.a, target.auth) });

    // Flag if A's request succeeds and returns B's data. "B's data" = A's body
    // equals B's own body, or contains B's email (a strong identity marker).
    const bEmail = target.auth?.userB.email ?? "";
    const returnedBsData =
      isSuccess(aAccess.response.status) &&
      ((bOwn.response.body.length > 0 && aAccess.response.body === bOwn.response.body) ||
        (bEmail.length > 0 && aAccess.response.body.includes(bEmail)));

    const findings: RawFinding[] = [];
    if (returnedBsData) {
      findings.push({
        check_id: "idor",
        title: `IDOR: User A can read User B's resource ${resourceTemplate}`,
        base_severity: "critical",
        endpoint: `GET ${resourceTemplate.replace("{id}", bId)}`,
        detail: `Using User A's token, a GET to ${resourceTemplate.replace("{id}", bId)} returned HTTP ${aAccess.response.status} containing User B's data (matched ${bEmail ? `B's email "${bEmail}"` : "B's own response body"}). Object-level authorization is missing.`,
        evidence: aAccess,
      });
    }

    return {
      findings,
      log: {
        status: "ran",
        message: returnedBsData
          ? `confirmed cross-account read of resource id ${bId}`
          : `attempted cross-account read of resource id ${bId}; access correctly denied`,
      },
    };
  },
};
