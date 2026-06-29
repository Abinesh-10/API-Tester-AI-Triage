import { readFileSync } from "fs";
import { join } from "path";
import { pool, query } from "./pool";
import type { AuthConfig, EndpointSpec, IdorConfig } from "../types";

// Applies schema.sql and seeds a single TARGET CONFIGURATION for the local
// Juice Shop demo. It seeds NO findings, NO scans — only a place to point the
// engine. All findings come from real scans.

const JUICE_SHOP_ENDPOINTS: EndpointSpec[] = [
  { method: "GET", path: "/rest/user/whoami", requiresAuth: true, sensitive: true },
  { method: "GET", path: "/api/Users", requiresAuth: true, sensitive: true },
  { method: "GET", path: "/api/Products", requiresAuth: false },
  { method: "GET", path: "/api/Feedbacks", requiresAuth: false },
  {
    method: "POST",
    path: "/api/Feedbacks",
    requiresAuth: false,
    sampleBody: { comment: "ok", rating: 3, captcha: "x", captchaId: 0 },
  },
  { method: "GET", path: "/rest/products/search", requiresAuth: false },
  { method: "GET", path: "/api/BasketItems", requiresAuth: true, sensitive: true },
];

const JUICE_SHOP_AUTH: AuthConfig = {
  loginPath: "/rest/user/login",
  registerPath: "/api/Users/",
  tokenJsonPath: "authentication.token",
  tokenCookieName: "token", // Juice Shop reads the session from a cookie
  userA: { email: "scanner.a@juice-sh.op", password: "Scanner-A-pw-9!" },
  userB: { email: "scanner.b@juice-sh.op", password: "Scanner-B-pw-9!" },
};

const JUICE_SHOP_IDOR: IdorConfig = {
  selfPath: "/rest/user/whoami",
  selfIdJsonPath: "user.id",
  resourceTemplate: "/api/Users/{id}",
};

async function main() {
  const schema = readFileSync(join(__dirname, "schema.sql"), "utf8");
  await pool.query(schema);
  console.log("[migrate] schema applied");

  const existing = await query<{ id: string }>(
    "SELECT id FROM targets WHERE name = $1",
    ["OWASP Juice Shop (local)"]
  );

  if (existing.length === 0) {
    const rows = await query<{ id: string }>(
      `INSERT INTO targets (name, base_url, endpoints, auth, idor)
       VALUES ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb)
       RETURNING id`,
      [
        "OWASP Juice Shop (local)",
        "http://localhost:3000",
        JSON.stringify(JUICE_SHOP_ENDPOINTS),
        JSON.stringify(JUICE_SHOP_AUTH),
        JSON.stringify(JUICE_SHOP_IDOR),
      ]
    );
    console.log(`[migrate] seeded Juice Shop target config: ${rows[0].id}`);
  } else {
    console.log("[migrate] Juice Shop target config already present, skipping");
  }

  await pool.end();
  console.log("[migrate] done");
}

main().catch((err) => {
  console.error("[migrate] failed:", err);
  process.exit(1);
});
