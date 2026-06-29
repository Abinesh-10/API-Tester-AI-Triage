import { query } from "../db/pool";
import type { CheckLogEntry, TargetConfig } from "../types";
import { provisionAuth } from "./auth";
import type { AuthTokens, Check, ScanContext } from "./checks/types";
import { brokenAuthCheck } from "./checks/brokenAuth";
import { idorCheck } from "./checks/idor";
import { jwtWeaknessCheck } from "./checks/jwtWeakness";
import { securityHeadersCheck } from "./checks/securityHeaders";
import { verboseErrorCheck } from "./checks/verboseError";

const CHECKS: Check[] = [
  securityHeadersCheck,
  verboseErrorCheck,
  brokenAuthCheck,
  idorCheck,
  jwtWeaknessCheck,
];

function mapTargetRow(row: any): TargetConfig {
  return {
    id: row.id,
    name: row.name,
    base_url: row.base_url,
    endpoints: row.endpoints ?? [],
    auth: row.auth ?? null,
    idor: row.idor ?? null,
    created_at: row.created_at,
  };
}

// Runs a scan end to end: provisions real auth tokens, executes each check,
// and persists only the findings the checks produced from real evidence.
export async function runScan(scanId: string, targetId: string): Promise<void> {
  const targetRows = await query<any>("SELECT * FROM targets WHERE id = $1", [targetId]);
  if (targetRows.length === 0) {
    await failScan(scanId, "target not found");
    return;
  }
  const target = mapTargetRow(targetRows[0]);

  await query("UPDATE scans SET status = 'running' WHERE id = $1", [scanId]);

  try {
    // Obtain real tokens up front (best-effort). Checks that need them and don't
    // have them will record a skip.
    let tokens: AuthTokens = { a: null, b: null };
    if (target.auth) {
      tokens = await provisionAuth(target.base_url, target.auth);
    }

    const ctx: ScanContext = { target, tokens };
    const checkLog: CheckLogEntry[] = [];

    for (const check of CHECKS) {
      try {
        const result = await check.run(ctx);

        for (const f of result.findings) {
          await query(
            `INSERT INTO findings (scan_id, check_id, title, base_severity, endpoint, detail, evidence)
             VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
            [scanId, f.check_id, f.title, f.base_severity, f.endpoint, f.detail, JSON.stringify(f.evidence)]
          );
        }

        checkLog.push({
          check_id: check.id,
          status: result.log.status,
          message: result.log.message,
          findings_count: result.findings.length,
        });
      } catch (err) {
        checkLog.push({
          check_id: check.id,
          status: "error",
          message: err instanceof Error ? err.message : String(err),
          findings_count: 0,
        });
      }
    }

    await query(
      `UPDATE scans SET status = 'completed', check_log = $2::jsonb, finished_at = now() WHERE id = $1`,
      [scanId, JSON.stringify(checkLog)]
    );
  } catch (err) {
    await failScan(scanId, err instanceof Error ? err.message : String(err));
  }
}

async function failScan(scanId: string, message: string): Promise<void> {
  await query(
    `UPDATE scans SET status = 'failed', error = $2, finished_at = now() WHERE id = $1`,
    [scanId, message]
  );
}
