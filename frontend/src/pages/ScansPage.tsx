import { ScanLine, ServerCrash } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { EmptyState } from "../components/EmptyState";
import { SeverityBar } from "../components/SeverityBar";
import { SkeletonRows } from "../components/Skeleton";
import { duration, relativeTime } from "../lib/format";
import { useNow } from "../lib/useNow";
import type { ScanStatus, ScanSummary } from "../types";

const STATUS_CLASS: Record<ScanStatus, string> = {
  queued: "text-ink-dim",
  running: "text-medium",
  completed: "text-info",
  failed: "text-critical",
};

export function ScansPage() {
  const [scans, setScans] = useState<ScanSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const now = useNow(true, 1000);

  useEffect(() => {
    document.title = "Scans · API Scanner";
    const load = () =>
      api
        .listScans()
        .then((s) => {
          setScans(s);
          setError(null);
        })
        .catch((e) => {
          setError(e.message);
          setScans([]);
        });
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="p-6">
      <header className="mb-5 border-b border-line pb-4">
        <h1 className="text-xl text-ink">Scans</h1>
        <p className="mt-1 text-xs text-ink-dim">
          Every row reflects a real scan; counts are computed from stored findings.
        </p>
      </header>

      <div className="border border-line">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 bg-surface">
            <tr className="border-b border-line text-[10px] uppercase tracking-widest text-ink-faint">
              <th className="px-3 py-2 font-medium">Scan</th>
              <th className="px-3 py-2 font-medium">Target</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Severity</th>
              <th className="px-3 py-2 font-medium">Findings</th>
              <th className="px-3 py-2 font-medium">Duration</th>
              <th className="px-3 py-2 font-medium">Started</th>
            </tr>
          </thead>
          <tbody>
            {scans?.map((s) => (
              <tr
                key={s.id}
                onClick={() => navigate(`/scans/${s.id}`)}
                className="cursor-pointer border-b border-line-soft last:border-0 hover:bg-surface"
              >
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-2 text-ink-dim">
                    <ScanLine className="h-3.5 w-3.5 text-ink-faint" strokeWidth={1.75} />
                    <span className="text-info">{s.id.slice(0, 8)}</span>
                  </div>
                </td>
                <td className="px-3 py-2.5 text-ink">{s.target_name}</td>
                <td className={`px-3 py-2.5 uppercase tracking-wide ${STATUS_CLASS[s.status]}`}>{s.status}</td>
                <td className="px-3 py-2.5">
                  <div className="w-28">
                    <SeverityBar counts={s.severity} />
                  </div>
                </td>
                <td className="px-3 py-2.5 text-ink-dim">{s.findings_count}</td>
                <td className="px-3 py-2.5 text-ink-faint">{duration(s.started_at, s.finished_at, now)}</td>
                <td className="px-3 py-2.5 text-ink-faint">{relativeTime(s.started_at, now)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {scans === null && <SkeletonRows rows={4} cols={5} />}
        {scans && scans.length === 0 && error && (
          <EmptyState
            icon={ServerCrash}
            tone="error"
            title="Can't reach the API"
            message="Scans couldn't be loaded. Start the backend on port 4000, then this list will populate."
          />
        )}
        {scans && scans.length === 0 && !error && (
          <EmptyState
            icon={ScanLine}
            title="No scans yet"
            message="Start a scan from the Targets view to see findings, evidence, and triage here."
          />
        )}
      </div>
    </div>
  );
}
