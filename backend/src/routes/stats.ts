import { Router } from "express";
import { query } from "../db/pool";

export const statsRouter = Router();

// Console-wide rollup, computed entirely from stored rows. Effective severity
// uses the triage value when present, otherwise the scanner's base severity.
statsRouter.get("/", async (_req, res) => {
  const [targets] = await query<{ n: number }>("SELECT COUNT(*)::int AS n FROM targets");
  const [findings] = await query<{ n: number }>("SELECT COUNT(*)::int AS n FROM findings");

  const statusRows = await query<{ status: string; n: number }>(
    "SELECT status, COUNT(*)::int AS n FROM scans GROUP BY status"
  );
  const by_status = { queued: 0, running: 0, completed: 0, failed: 0 } as Record<string, number>;
  for (const r of statusRows) by_status[r.status] = r.n;
  const scans = statusRows.reduce((sum, r) => sum + r.n, 0);

  const sevRows = await query<{ sev: string; n: number }>(
    `SELECT COALESCE(tr.severity, f.base_severity) AS sev, COUNT(*)::int AS n
     FROM findings f LEFT JOIN triage tr ON tr.finding_id = f.id
     GROUP BY COALESCE(tr.severity, f.base_severity)`
  );
  const severity = { critical: 0, high: 0, medium: 0, low: 0, info: 0 } as Record<string, number>;
  for (const r of sevRows) severity[r.sev] = r.n;

  const [triaged] = await query<{ n: number }>("SELECT COUNT(*)::int AS n FROM triage");

  res.json({
    targets: targets.n,
    scans,
    findings: findings.n,
    triaged: triaged.n,
    by_status,
    severity,
  });
});
