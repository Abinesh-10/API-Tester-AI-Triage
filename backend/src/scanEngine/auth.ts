import type { AuthConfig } from "../types";
import { joinUrl, probe, readJsonPath } from "./httpClient";
import type { AuthTokens } from "./checks/types";

// Attempts to register (idempotently) and log in both test accounts, returning
// real bearer tokens. Registration failures are tolerated (account may already
// exist); only a successful login yields a token. No token is ever invented.
export async function provisionAuth(
  baseUrl: string,
  auth: AuthConfig
): Promise<AuthTokens> {
  const a = await ensureAccount(baseUrl, auth, auth.userA);
  const b = await ensureAccount(baseUrl, auth, auth.userB);
  return { a, b };
}

async function ensureAccount(
  baseUrl: string,
  auth: AuthConfig,
  creds: { email: string; password: string }
): Promise<string | null> {
  if (auth.registerPath) {
    // Best-effort registration. Different targets accept slightly different
    // shapes; we send the common fields and ignore the outcome — login is the
    // source of truth for whether the account is usable.
    await probe(joinUrl(baseUrl, auth.registerPath), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: creds.email,
        password: creds.password,
        passwordRepeat: creds.password,
        securityQuestion: { id: 1 },
        securityAnswer: "scanner",
      }),
    });
  }

  const loginEvidence = await probe(joinUrl(baseUrl, auth.loginPath), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: creds.email, password: creds.password }),
  });

  if (loginEvidence.response.status < 200 || loginEvidence.response.status >= 300) {
    return null;
  }

  try {
    const parsed = JSON.parse(loginEvidence.response.body);
    const token = readJsonPath(parsed, auth.tokenJsonPath);
    return typeof token === "string" && token.length > 0 ? token : null;
  } catch {
    return null;
  }
}

// Builds auth headers for a probe. Always sends the bearer token; additionally
// sends it as a cookie when the target authenticates via cookie (e.g. Juice Shop).
export function authHeaders(token: string, auth: AuthConfig | null): Record<string, string> {
  const headers: Record<string, string> = { authorization: `Bearer ${token}` };
  if (auth?.tokenCookieName) headers["cookie"] = `${auth.tokenCookieName}=${token}`;
  return headers;
}
