import Anthropic from "@anthropic-ai/sdk";
import { config } from "../config";
import type { HttpEvidence, Severity } from "../types";

export interface TriageInput {
  finding_id: string;
  check_id: string;
  title: string;
  base_severity: Severity;
  endpoint: string;
  detail: string;
  evidence: HttpEvidence;
}

export interface TriageOutput {
  finding_id: string;
  severity: Severity;
  reasoning: string;
  risk_explanation: string;
  remediation: string;
}

const SYSTEM_PROMPT = `You are a security triage assistant inside a VAPT tooling pipeline.

You are given findings that were ALREADY discovered by an automated scan engine. Each
finding carries a real captured HTTP request/response pair as evidence. Your job is to
EXPLAIN these findings — not to discover new ones.

Hard rules:
- Never invent a vulnerability that is not supported by the supplied evidence.
- If the evidence is weak or ambiguous, say so and assign a lower/cautious severity.
- Base severity on impact and exploitability, reasoning in CVSS terms (do not output a
  numeric vector, just reason qualitatively).
- Remediation must be concrete and specific to the observed endpoint/behaviour.
- Return one result object per supplied finding, echoing its finding_id exactly.

Severity must be one of: critical, high, medium, low, info.`;

// JSON schema constraining the model's output to the per-finding triage shape.
const OUTPUT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    results: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          finding_id: { type: "string" },
          severity: { type: "string", enum: ["critical", "high", "medium", "low", "info"] },
          reasoning: { type: "string" },
          risk_explanation: { type: "string" },
          remediation: { type: "string" },
        },
        required: ["finding_id", "severity", "reasoning", "risk_explanation", "remediation"],
      },
    },
  },
  required: ["results"],
} as const;

// Trim evidence bodies so a batch stays within a sane token budget while still
// giving the model the real response content to reason about.
function trimEvidence(e: HttpEvidence): HttpEvidence {
  const cap = 4000;
  return {
    ...e,
    response: {
      ...e.response,
      body: e.response.body.length > cap ? e.response.body.slice(0, cap) + "\n…[truncated]" : e.response.body,
    },
  };
}

export async function triageBatch(findings: TriageInput[]): Promise<TriageOutput[]> {
  const client = new Anthropic({ apiKey: config.anthropicApiKey });

  const payload = findings.map((f) => ({
    finding_id: f.finding_id,
    check: f.check_id,
    title: f.title,
    scanner_base_severity: f.base_severity,
    endpoint: f.endpoint,
    observed: f.detail,
    evidence: trimEvidence(f.evidence),
  }));

  const response = await client.messages.create({
    model: config.anthropicModel,
    max_tokens: 8192,
    thinking: { type: "adaptive" },
    system: SYSTEM_PROMPT,
    output_config: { format: { type: "json_schema", schema: OUTPUT_SCHEMA } },
    messages: [
      {
        role: "user",
        content:
          "Triage the following findings. Return JSON matching the schema, one result per finding.\n\n" +
          JSON.stringify(payload, null, 2),
      },
    ],
  } as any);

  const textBlock = response.content.find((b: any) => b.type === "text") as
    | { type: "text"; text: string }
    | undefined;
  if (!textBlock) throw new Error("triage: model returned no text content");

  const parsed = extractJson(textBlock.text) as { results: TriageOutput[] };
  if (!parsed || !Array.isArray(parsed.results)) {
    throw new Error("triage: model response did not contain a results array");
  }
  return parsed.results;
}

// Robustly parse the model's JSON even if it is wrapped in a code fence or prose.
function extractJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // Strip ```json fences if present, else slice the outermost object.
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
    const candidate = fenced ? fenced[1] : trimmed.slice(trimmed.indexOf("{"), trimmed.lastIndexOf("}") + 1);
    return JSON.parse(candidate);
  }
}
