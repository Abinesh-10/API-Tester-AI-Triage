import type { Severity } from "../types";

// Full class strings (no dynamic interpolation) so Tailwind keeps them at build.
const STYLES: Record<Severity, string> = {
  critical: "text-critical border-critical",
  high: "text-high border-high",
  medium: "text-medium border-medium",
  low: "text-low border-low",
  info: "text-info border-info",
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span
      className={`inline-block border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${STYLES[severity]}`}
    >
      {severity}
    </span>
  );
}
