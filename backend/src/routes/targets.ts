import { Router } from "express";
import multer from "multer";
import { query } from "../db/pool";
import type { EndpointSpec } from "../types";

export const targetsRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

targetsRouter.get("/", async (_req, res) => {
  const rows = await query(
    `SELECT t.*, COUNT(s.id)::int AS scan_count
     FROM targets t LEFT JOIN scans s ON s.target_id = t.id
     GROUP BY t.id ORDER BY t.created_at DESC`
  );
  res.json(rows);
});

targetsRouter.get("/:id", async (req, res) => {
  const rows = await query("SELECT * FROM targets WHERE id = $1", [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ error: "target not found" });
  res.json(rows[0]);
});

targetsRouter.post("/", async (req, res) => {
  const { name, base_url, endpoints, auth, idor } = req.body ?? {};
  if (typeof name !== "string" || typeof base_url !== "string") {
    return res.status(400).json({ error: "name and base_url are required" });
  }
  if (!Array.isArray(endpoints) || endpoints.length === 0) {
    return res.status(400).json({ error: "at least one endpoint is required" });
  }
  const rows = await query(
    `INSERT INTO targets (name, base_url, endpoints, auth, idor)
     VALUES ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb) RETURNING *`,
    [name, base_url, JSON.stringify(endpoints), auth ? JSON.stringify(auth) : null, idor ? JSON.stringify(idor) : null]
  );
  res.status(201).json(rows[0]);
});

// Create a target by parsing a real OpenAPI (Swagger) JSON spec into endpoints.
targetsRouter.post("/from-openapi", upload.single("spec"), async (req, res) => {
  const name = req.body?.name;
  const base_url = req.body?.base_url;
  if (typeof name !== "string" || typeof base_url !== "string") {
    return res.status(400).json({ error: "name and base_url are required" });
  }
  if (!req.file) return res.status(400).json({ error: "spec file is required" });

  let spec: any;
  try {
    spec = JSON.parse(req.file.buffer.toString("utf8"));
  } catch {
    return res.status(400).json({ error: "spec is not valid JSON" });
  }

  const endpoints = extractEndpoints(spec);
  if (endpoints.length === 0) {
    return res.status(400).json({ error: "no paths found in the OpenAPI spec" });
  }

  const rows = await query(
    `INSERT INTO targets (name, base_url, endpoints) VALUES ($1, $2, $3::jsonb) RETURNING *`,
    [name, base_url, JSON.stringify(endpoints)]
  );
  res.status(201).json(rows[0]);
});

const HTTP_METHODS = ["get", "post", "put", "patch", "delete"];

function extractEndpoints(spec: any): EndpointSpec[] {
  const out: EndpointSpec[] = [];
  const paths = spec?.paths ?? {};
  const hasGlobalSecurity = Array.isArray(spec?.security) && spec.security.length > 0;
  for (const [path, item] of Object.entries<any>(paths)) {
    for (const method of HTTP_METHODS) {
      const op = item?.[method];
      if (!op) continue;
      const requiresAuth =
        (Array.isArray(op.security) && op.security.length > 0) || hasGlobalSecurity;
      out.push({ method: method.toUpperCase(), path, requiresAuth });
    }
  }
  return out;
}
