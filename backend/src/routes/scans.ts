import { Router } from "express";
import { query } from "../db/pool";
import { runScan } from "../scanEngine";
import { triageScan, TriageNotConfiguredError } from "../triage";

export const scansRouter = Router();

// List scans with target name, finding counts, and an effective-severity
// breakdown — all computed from real rows (triage severity overrides base).
scansRouter.get("/", async (_req, res) => {
  const rows = await query<any>(
    `SELECT s.id, s.status, s.started_at, s.finished_at, s.error,
            t.name AS target_name, t.base_url,
            COUNT(f.id)::int AS findings_count,
            COUNT(*) FILTER (WHERE COALESCE(tr.severity, f.base_severity) = 'critical')::int AS critical,
            COUNT(*) FILTER (WHERE COALESCE(tr.severity, f.base_severity) = 'high')::int     AS high,
            COUNT(*) FILTER (WHERE COALESCE(tr.severity, f.base_severity) = 'medium')::int   AS medium,
            COUNT(*) FILTER (WHERE COALESCE(tr.severity, f.base_severity) = 'low')::int       AS low,
            COUNT(*) FILTER (WHERE COALESCE(tr.severity, f.base_severity) = 'info')::int      AS info
     FROM scans s
     JOIN targets t ON t.id = s.target_id
     LEFT JOIN findings f ON f.scan_id = s.id
     LEFT JOIN triage tr ON tr.finding_id = f.id
     GROUP BY s.id, t.name, t.base_url
     ORDER BY s.started_at DESC`
  );
  res.json(
    rows.map((r) => ({
      id: r.id,
      status: r.status,
      started_at: r.started_at,
      finished_at: r.finished_at,
      error: r.error,
      target_name: r.target_name,
      base_url: r.base_url,
      findings_count: r.findings_count,
      severity: {
        critical: r.critical,
        high: r.high,
        medium: r.medium,
        low: r.low,
        info: r.info,
      },
    }))
  );
});

scansRouter.get("/:id", async (req, res) => {
  const rows = await query(
    `SELECT s.*, t.name AS target_name, t.base_url
     FROM scans s JOIN targets t ON t.id = s.target_id WHERE s.id = $1`,
    [req.params.id]
  );
  if (rows.length === 0) return res.status(404).json({ error: "scan not found" });
  res.json(rows[0]);
});

// Findings for a scan, left-joined with their triage. Severity-sortable client-side.
scansRouter.get("/:id/findings", async (req, res) => {
  const rows = await query(
    `SELECT f.*, t.severity AS triage_severity, t.reasoning, t.risk_explanation,
            t.remediation, t.model AS triage_model, t.created_at AS triage_created_at
     FROM findings f
     LEFT JOIN triage t ON t.finding_id = f.id
     WHERE f.scan_id = $1`,
    [req.params.id]
  );
  res.json(rows);
});

// Start a scan. Runs asynchronously; the client polls GET /:id for status.
scansRouter.post("/", async (req, res) => {
  const targetId = req.body?.target_id;
  if (typeof targetId !== "string") {
    return res.status(400).json({ error: "target_id is required" });
  }
  const targets = await query("SELECT id FROM targets WHERE id = $1", [targetId]);
  if (targets.length === 0) return res.status(404).json({ error: "target not found" });

  const rows = await query<{ id: string }>(
    "INSERT INTO scans (target_id, status) VALUES ($1, 'queued') RETURNING *",
    [targetId]
  );
  const scan = rows[0];

  // Fire and forget; runScan persists status transitions.
  runScan(scan.id, targetId).catch((err) => {
    console.error(`[scan ${scan.id}] unhandled error:`, err);
  });

  res.status(202).json(scan);
});

// Trigger AI triage for all untriaged findings of a scan.
scansRouter.post("/:id/triage", async (req, res) => {
  try {
    const written = await triageScan(req.params.id);
    res.json({ triaged: written.length, results: written });
  } catch (err) {
    if (err instanceof TriageNotConfiguredError) {
      return res.status(400).json({ error: err.message });
    }
    console.error("[triage] error:", err);
    res.status(500).json({ error: err instanceof Error ? err.message : "triage failed" });
  }
});
