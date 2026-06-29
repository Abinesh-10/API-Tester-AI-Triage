import { config, triageEnabled } from "../config";
import { query } from "../db/pool";
import type { Triage } from "../types";
import { triageBatch, type TriageInput } from "./anthropicClient";

export class TriageNotConfiguredError extends Error {
  constructor() {
    super("Triage is not configured: set ANTHROPIC_API_KEY in the backend environment.");
    this.name = "TriageNotConfiguredError";
  }
}

// Triages every finding of a scan that does not yet have triage. The triage
// module READS findings and WRITES to the triage table — it has no capability to
// create a finding. That separation is structural, not just convention.
export async function triageScan(scanId: string): Promise<Triage[]> {
  if (!triageEnabled()) throw new TriageNotConfiguredError();

  const rows = await query<any>(
    `SELECT f.id, f.check_id, f.title, f.base_severity, f.endpoint, f.detail, f.evidence
     FROM findings f
     LEFT JOIN triage t ON t.finding_id = f.id
     WHERE f.scan_id = $1 AND t.finding_id IS NULL`,
    [scanId]
  );

  if (rows.length === 0) return [];

  const inputs: TriageInput[] = rows.map((r) => ({
    finding_id: r.id,
    check_id: r.check_id,
    title: r.title,
    base_severity: r.base_severity,
    endpoint: r.endpoint,
    detail: r.detail,
    evidence: r.evidence,
  }));

  const outputs = await triageBatch(inputs);
  const byId = new Map(outputs.map((o) => [o.finding_id, o]));

  const written: Triage[] = [];
  for (const input of inputs) {
    const out = byId.get(input.finding_id);
    if (!out) continue; // model omitted this finding; leave it untriaged rather than guess

    const result = await query<Triage>(
      `INSERT INTO triage (finding_id, severity, reasoning, risk_explanation, remediation, model)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (finding_id) DO UPDATE
         SET severity = EXCLUDED.severity,
             reasoning = EXCLUDED.reasoning,
             risk_explanation = EXCLUDED.risk_explanation,
             remediation = EXCLUDED.remediation,
             model = EXCLUDED.model,
             created_at = now()
       RETURNING *`,
      [input.finding_id, out.severity, out.reasoning, out.risk_explanation, out.remediation, config.anthropicModel]
    );
    written.push(result[0]);
  }

  return written;
}
