import { createHmac } from "crypto";
import { joinUrl, probe } from "../httpClient";
import type { Check, CheckResult, RawFinding, ScanContext } from "./types";

// Small known-weak-secret wordlist for the HS256 crack attempt. The crack either
// succeeds against a real signature or it does not — nothing is faked.
const WEAK_SECRETS = [
  "secret", "password", "123456", "changeme", "admin", "jwt", "secretkey",
  "your-256-bit-secret", "supersecret", "test", "key", "qwerty", "default",
];

function b64urlDecode(part: string): string {
  const pad = part.length % 4 === 0 ? "" : "=".repeat(4 - (part.length % 4));
  return Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/") + pad, "base64").toString("utf8");
}

function hs256(signingInput: string, secret: string): string {
  return createHmac("sha256", secret).update(signingInput).digest("base64url");
}

export const jwtWeaknessCheck: Check = {
  id: "jwt_weakness",
  async run(ctx: ScanContext): Promise<CheckResult> {
    const { target, tokens } = ctx;
    if (!target.auth || !tokens.a) {
      return { findings: [], log: { status: "skipped", message: "no JWT in use (auth not configured or login failed)" } };
    }

    const token = tokens.a;
    const parts = token.split(".");
    if (parts.length !== 3) {
      return { findings: [], log: { status: "skipped", message: "token is not a 3-part JWT" } };
    }

    // Re-probe the login endpoint so the finding carries a real HTTP exchange as
    // evidence (the request/response that issued this token).
    const evidence = await probe(joinUrl(target.base_url, target.auth.loginPath), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: target.auth.userA.email,
        password: target.auth.userA.password,
      }),
    });

    let header: any;
    try {
      header = JSON.parse(b64urlDecode(parts[0]));
    } catch {
      return { findings: [], log: { status: "skipped", message: "could not decode JWT header" } };
    }

    const findings: RawFinding[] = [];
    const alg = String(header.alg ?? "").toLowerCase();

    if (alg === "none") {
      findings.push({
        check_id: "jwt_weakness",
        title: "JWT accepts alg: none",
        base_severity: "critical",
        endpoint: `POST ${target.auth.loginPath}`,
        detail: `The issued JWT header declares "alg": "none", allowing unsigned tokens to be forged and accepted.`,
        evidence,
      });
    }

    let crackedSecret: string | null = null;
    if (alg === "hs256") {
      const signingInput = `${parts[0]}.${parts[1]}`;
      for (const secret of WEAK_SECRETS) {
        if (hs256(signingInput, secret) === parts[2]) {
          crackedSecret = secret;
          break;
        }
      }
      if (crackedSecret) {
        findings.push({
          check_id: "jwt_weakness",
          title: "JWT signed with a weak/guessable HS256 secret",
          base_severity: "critical",
          endpoint: `POST ${target.auth.loginPath}`,
          detail: `The HS256 signature was reproduced using the secret "${crackedSecret}" from a known-weak-secret wordlist. Any token can be forged and signed.`,
          evidence,
        });
      }
    }

    const summary =
      findings.length > 0
        ? `weakness found (alg=${header.alg})`
        : `token uses alg=${header.alg}; no alg:none and not crackable with the weak-secret wordlist`;

    return { findings, log: { status: "ran", message: summary } };
  },
};
