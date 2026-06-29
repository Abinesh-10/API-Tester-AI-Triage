import type { Severity } from "../types";

export const SEVERITY_ORDER: Severity[] = ["critical", "high", "medium", "low", "info"];

// Tailwind text/border color tokens per severity (defined in tailwind.config.js).
export const severityToken: Record<Severity, string> = {
  critical: "critical",
  high: "high",
  medium: "medium",
  low: "low",
  info: "info",
};

export function rankSeverity(s: Severity): number {
  return SEVERITY_ORDER.indexOf(s);
}
