import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { query } from "../db/pool";
import type { Severity } from "../types";

interface ReportFinding {
  id: string;
  check_id: string;
  title: string;
  base_severity: Severity;
  endpoint: string;
  detail: string;
  evidence: any;
  t_severity: Severity | null;
  reasoning: string | null;
  risk_explanation: string | null;
  remediation: string | null;
}

const SEV_ORDER: Severity[] = ["critical", "high", "medium", "low", "info"];
const SEV_COLOR: Record<Severity, [number, number, number]> = {
  critical: [0.62, 0.12, 0.12],
  high: [0.7, 0.32, 0.12],
  medium: [0.72, 0.55, 0.13],
  low: [0.55, 0.5, 0.2],
  info: [0.18, 0.45, 0.45],
};

// Generates a VAPT-style PDF entirely from rows the engine and triage layer
// actually wrote. No placeholder sections, no invented content.
export async function generateReport(scanId: string): Promise<Uint8Array> {
  const scanRows = await query<any>(
    `SELECT s.*, t.name AS target_name, t.base_url
     FROM scans s JOIN targets t ON t.id = s.target_id
     WHERE s.id = $1`,
    [scanId]
  );
  if (scanRows.length === 0) throw new Error("scan not found");
  const scan = scanRows[0];

  const findings = await query<ReportFinding>(
    `SELECT f.*, t.severity AS t_severity, t.reasoning, t.risk_explanation, t.remediation
     FROM findings f
     LEFT JOIN triage t ON t.finding_id = f.id
     WHERE f.scan_id = $1`,
    [scanId]
  );

  const effSeverity = (f: ReportFinding): Severity => f.t_severity ?? f.base_severity;
  findings.sort((a, b) => SEV_ORDER.indexOf(effSeverity(a)) - SEV_ORDER.indexOf(effSeverity(b)));

  const counts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const f of findings) counts[effSeverity(f)]++;

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);

  const ctx: Ctx = {
    doc, font, bold, mono,
    page: doc.addPage(),
    y: 0,
    margin: 50,
  };
  ctx.y = ctx.page.getHeight() - ctx.margin;

  // ---- Title / cover ----
  heading(ctx, "API Security Assessment Report", 22, bold);
  gap(ctx, 6);
  text(ctx, `Target: ${scan.target_name} (${scan.base_url})`, 11);
  text(ctx, `Scan ID: ${scan.id}`, 9, mono);
  text(ctx, `Status: ${scan.status}    Started: ${fmt(scan.started_at)}    Finished: ${fmt(scan.finished_at)}`, 9);
  gap(ctx, 14);

  // ---- Executive summary ----
  heading(ctx, "1. Executive Summary", 14, bold);
  gap(ctx, 4);
  const total = findings.length;
  text(
    ctx,
    `This assessment executed automated OWASP API Top-10-aligned checks against the target above. ` +
      `${total} finding(s) were confirmed from real HTTP evidence.`,
    10
  );
  gap(ctx, 6);
  for (const s of SEV_ORDER) {
    if (counts[s] === 0) continue;
    severityLine(ctx, s, counts[s]);
  }
  gap(ctx, 14);

  // ---- Methodology ----
  heading(ctx, "2. Methodology", 14, bold);
  gap(ctx, 4);
  text(ctx, "Each finding originates from an actual request/response pair. Checks executed:", 10);
  const log: any[] = Array.isArray(scan.check_log) ? scan.check_log : [];
  for (const entry of log) {
    text(ctx, `• ${entry.check_id}: ${entry.status} — ${entry.message} (${entry.findings_count} finding(s))`, 9);
  }
  gap(ctx, 14);

  // ---- Findings table ----
  heading(ctx, "3. Findings Overview", 14, bold);
  gap(ctx, 6);
  tableHeader(ctx);
  findings.forEach((f, i) => {
    tableRow(ctx, `F-${String(i + 1).padStart(3, "0")}`, effSeverity(f), f.title, f.endpoint);
  });
  gap(ctx, 14);

  // ---- Detailed findings with evidence ----
  heading(ctx, "4. Detailed Findings & Evidence", 14, bold);
  gap(ctx, 4);
  findings.forEach((f, i) => {
    detailedFinding(ctx, i + 1, f, effSeverity(f));
  });

  return doc.save();
}

interface Ctx {
  doc: PDFDocument;
  font: PDFFont;
  bold: PDFFont;
  mono: PDFFont;
  page: PDFPage;
  y: number;
  margin: number;
}

function fmt(v: string | null): string {
  return v ? new Date(v).toISOString().replace("T", " ").slice(0, 19) + "Z" : "—";
}

function ensureSpace(ctx: Ctx, needed: number) {
  if (ctx.y - needed < ctx.margin) {
    ctx.page = ctx.doc.addPage();
    ctx.y = ctx.page.getHeight() - ctx.margin;
  }
}

function heading(ctx: Ctx, t: string, size: number, f: PDFFont) {
  ensureSpace(ctx, size + 6);
  ctx.page.drawText(t, { x: ctx.margin, y: ctx.y - size, size, font: f, color: rgb(0.1, 0.12, 0.14) });
  ctx.y -= size + 4;
}

function text(ctx: Ctx, t: string, size: number, f?: PDFFont) {
  const usedFont = f ?? ctx.font;
  const maxWidth = ctx.page.getWidth() - ctx.margin * 2;
  for (const line of wrap(t, usedFont, size, maxWidth)) {
    ensureSpace(ctx, size + 3);
    ctx.page.drawText(line, { x: ctx.margin, y: ctx.y - size, size, font: usedFont, color: rgb(0.2, 0.2, 0.22) });
    ctx.y -= size + 3;
  }
}

function gap(ctx: Ctx, n: number) {
  ctx.y -= n;
}

function severityLine(ctx: Ctx, s: Severity, count: number) {
  ensureSpace(ctx, 14);
  const [r, g, b] = SEV_COLOR[s];
  ctx.page.drawRectangle({ x: ctx.margin, y: ctx.y - 11, width: 10, height: 10, color: rgb(r, g, b) });
  ctx.page.drawText(`${s.toUpperCase()}: ${count}`, {
    x: ctx.margin + 16,
    y: ctx.y - 10,
    size: 10,
    font: ctx.bold,
    color: rgb(0.2, 0.2, 0.22),
  });
  ctx.y -= 16;
}

function tableHeader(ctx: Ctx) {
  ensureSpace(ctx, 16);
  const cols = ["Ref", "Severity", "Title", "Endpoint"];
  const xs = [ctx.margin, ctx.margin + 50, ctx.margin + 130, ctx.margin + 330];
  cols.forEach((c, i) => {
    ctx.page.drawText(c, { x: xs[i], y: ctx.y - 10, size: 9, font: ctx.bold, color: rgb(0.1, 0.12, 0.14) });
  });
  ctx.y -= 14;
}

function tableRow(ctx: Ctx, ref: string, sev: Severity, title: string, endpoint: string) {
  ensureSpace(ctx, 14);
  const xs = [ctx.margin, ctx.margin + 50, ctx.margin + 130, ctx.margin + 330];
  const [r, g, b] = SEV_COLOR[sev];
  ctx.page.drawText(ref, { x: xs[0], y: ctx.y - 9, size: 8, font: ctx.mono, color: rgb(0.2, 0.2, 0.22) });
  ctx.page.drawText(sev.toUpperCase(), { x: xs[1], y: ctx.y - 9, size: 8, font: ctx.bold, color: rgb(r, g, b) });
  ctx.page.drawText(clip(title, ctx.font, 8, 195), { x: xs[2], y: ctx.y - 9, size: 8, font: ctx.font, color: rgb(0.2, 0.2, 0.22) });
  ctx.page.drawText(clip(endpoint, ctx.mono, 7, 160), { x: xs[3], y: ctx.y - 9, size: 7, font: ctx.mono, color: rgb(0.2, 0.2, 0.22) });
  ctx.y -= 13;
}

function detailedFinding(ctx: Ctx, n: number, f: ReportFinding, sev: Severity) {
  gap(ctx, 8);
  ensureSpace(ctx, 40);
  const [r, g, b] = SEV_COLOR[sev];
  ctx.page.drawText(`F-${String(n).padStart(3, "0")}  [${sev.toUpperCase()}]  ${f.title}`, {
    x: ctx.margin,
    y: ctx.y - 12,
    size: 11,
    font: ctx.bold,
    color: rgb(r, g, b),
  });
  ctx.y -= 18;
  text(ctx, `Endpoint: ${f.endpoint}    Check: ${f.check_id}`, 9, ctx.mono);
  text(ctx, `Observation: ${f.detail}`, 9);

  if (f.risk_explanation) text(ctx, `Risk: ${f.risk_explanation}`, 9);
  if (f.reasoning) text(ctx, `Severity reasoning: ${f.reasoning}`, 9);
  if (f.remediation) text(ctx, `Remediation: ${f.remediation}`, 9);
  if (!f.t_severity) text(ctx, "AI triage not yet run for this finding.", 8);

  gap(ctx, 4);
  text(ctx, "Evidence — request:", 9, ctx.bold);
  const req = f.evidence?.request ?? {};
  monoBlock(ctx, `${req.method ?? ""} ${req.url ?? ""}`);
  if (req.body) monoBlock(ctx, String(req.body).slice(0, 600));
  text(ctx, "Evidence — response:", 9, ctx.bold);
  const resp = f.evidence?.response ?? {};
  monoBlock(ctx, `HTTP ${resp.status ?? ""} ${resp.statusText ?? ""}  (${resp.timeMs ?? "?"} ms)`);
  monoBlock(ctx, String(resp.body ?? "").slice(0, 800));
  gap(ctx, 6);
}

function monoBlock(ctx: Ctx, t: string) {
  const maxWidth = ctx.page.getWidth() - ctx.margin * 2;
  for (const line of wrap(t, ctx.mono, 7, maxWidth)) {
    ensureSpace(ctx, 10);
    ctx.page.drawText(line, { x: ctx.margin, y: ctx.y - 7, size: 7, font: ctx.mono, color: rgb(0.3, 0.3, 0.32) });
    ctx.y -= 9;
  }
}

function wrap(t: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const out: string[] = [];
  for (const rawLine of String(t).split(/\r?\n/)) {
    let current = "";
    for (const word of rawLine.split(/\s+/)) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) > maxWidth && current) {
        out.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    out.push(current);
  }
  return out.length ? out : [""];
}

function clip(t: string, font: PDFFont, size: number, maxWidth: number): string {
  let s = t;
  while (s.length > 1 && font.widthOfTextAtSize(s, size) > maxWidth) s = s.slice(0, -2);
  return s === t ? s : s + "…";
}
