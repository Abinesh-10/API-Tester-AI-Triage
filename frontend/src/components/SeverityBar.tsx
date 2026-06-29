import { SEVERITY_ORDER } from "../lib/severity";
import type { Severity } from "../types";

const BG: Record<Severity, string> = {
  critical: "bg-critical",
  high: "bg-high",
  medium: "bg-medium",
  low: "bg-low",
  info: "bg-info",
};

// Proportional severity distribution computed entirely from real counts.
export function SeverityBar({ counts }: { counts: Record<Severity, number> }) {
  const total = SEVERITY_ORDER.reduce((sum, s) => sum + counts[s], 0);
  if (total === 0) {
    return <div className="h-2 w-full bg-surface-2" aria-hidden />;
  }
  return (
    <div className="flex h-2 w-full overflow-hidden bg-surface-2" role="img" aria-label="severity distribution">
      {SEVERITY_ORDER.map((s) =>
        counts[s] > 0 ? (
          <div
            key={s}
            className={BG[s]}
            style={{ width: `${(counts[s] / total) * 100}%` }}
            title={`${s}: ${counts[s]}`}
          />
        ) : null
      )}
    </div>
  );
}
