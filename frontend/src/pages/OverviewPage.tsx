import {
  Crosshair,
  FileText,
  LayoutGrid,
  ScanLine,
  ServerCrash,
  Sparkles,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { EmptyState } from "../components/EmptyState";
import { SeverityBadge } from "../components/SeverityBadge";
import { SeverityBar } from "../components/SeverityBar";
import { SkeletonBlock } from "../components/Skeleton";
import { duration, relativeTime } from "../lib/format";
import { SEVERITY_ORDER } from "../lib/severity";
import { useNow } from "../lib/useNow";
import type { ScanStatus, ScanSummary, Stats } from "../types";

const STATUS_CLASS: Record<ScanStatus, string> = {
  queued: "text-ink-dim",
  running: "text-medium",
  completed: "text-info",
  failed: "text-critical",
};

export function OverviewPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [scans, setScans] = useState<ScanSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const now = useNow(true, 1000);

  useEffect(() => {
    document.title = "Overview · API Scanner";
    const load = () =>
      Promise.all([api.stats(), api.listScans()])
        .then(([st, sc]) => {
          setStats(st);
          setScans(sc);
          setError(null);
        })
        .catch((e) => {
          setError(e.message);
          setStats(null);
          setScans([]);
        });
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  if (error && !stats) {
    return (
      <div className="p-6">
        <header className="mb-5 border-b border-line pb-4">
          <h1 className="text-xl text-ink">Overview</h1>
        </header>
        <div className="border border-line">
          <EmptyState
            icon={ServerCrash}
            tone="error"
            title="Can't reach the API"
            message="Start the backend on port 4000 and run the migration; this console populates from real data only."
          />
        </div>
      </div>
    );
  }

  const recent = (scans ?? []).slice(0, 6);

  return (
    <div className="p-6">
      <header className="mb-5 border-b border-line pb-4">
        <h1 className="text-xl text-ink">Overview</h1>
        <p className="mt-1 text-xs text-ink-dim">
          Console rollup across all scans. Every figure is computed from stored evidence.
        </p>
      </header>

      <div className="mb-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Crosshair} label="Targets" value={stats?.targets} to="/targets" />
        <StatCard icon={ScanLine} label="Scans" value={stats?.scans} to="/scans" />
        <StatCard icon={FileText} label="Findings" value={stats?.findings} />
        <StatCard icon={Sparkles} label="Triaged" value={stats?.triaged} />
      </div>

      <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="border border-line bg-surface p-4 lg:col-span-2">
          <div className="mb-3 text-[10px] uppercase tracking-widest text-ink-faint">
            Severity distribution (effective)
          </div>
          {stats ? (
            <>
              <SeverityBar counts={stats.severity} />
              <div className="mt-3 grid grid-cols-5 gap-2">
                {SEVERITY_ORDER.map((s) => (
                  <div key={s} className="flex flex-col items-start gap-1 border border-line-soft px-2 py-2">
                    <SeverityBadge severity={s} />
                    <span className="font-mono text-lg leading-none text-ink">{stats.severity[s]}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <SkeletonBlock className="h-24 w-full" />
          )}
        </section>

        <section className="border border-line bg-surface p-4">
          <div className="mb-3 text-[10px] uppercase tracking-widest text-ink-faint">Scan status</div>
          {stats ? (
            <div className="space-y-2 text-xs">
              {(["completed", "running", "queued", "failed"] as ScanStatus[]).map((st) => (
                <div key={st} className="flex items-center justify-between">
                  <span className={`uppercase tracking-wide ${STATUS_CLASS[st]}`}>{st}</span>
                  <span className="font-mono text-ink">{stats.by_status[st] ?? 0}</span>
                </div>
              ))}
            </div>
          ) : (
            <SkeletonBlock className="h-24 w-full" />
          )}
        </section>
      </div>

      <section className="border border-line">
        <div className="flex items-center justify-between border-b border-line bg-surface px-3 py-2">
          <span className="text-[10px] uppercase tracking-widest text-ink-faint">Recent scans</span>
          <Link to="/scans" className="text-[10px] uppercase tracking-wide text-ink-faint hover:text-info">
            view all
          </Link>
        </div>
        {scans === null ? (
          <div className="p-4">
            <SkeletonBlock className="h-20 w-full" />
          </div>
        ) : recent.length === 0 ? (
          <EmptyState
            icon={LayoutGrid}
            title="No scans yet"
            message="Run a scan from the Targets view to populate the console."
          />
        ) : (
          recent.map((s) => (
            <button
              key={s.id}
              onClick={() => navigate(`/scans/${s.id}`)}
              className="flex w-full items-center gap-3 border-b border-line-soft px-3 py-2.5 text-left last:border-0 hover:bg-surface"
            >
              <span className="font-mono text-[11px] text-info">{s.id.slice(0, 8)}</span>
              <span className="w-40 truncate text-xs text-ink">{s.target_name}</span>
              <span className={`w-20 text-[10px] uppercase tracking-wide ${STATUS_CLASS[s.status]}`}>
                {s.status}
              </span>
              <div className="w-40">
                <SeverityBar counts={s.severity} />
              </div>
              <span className="font-mono text-[11px] text-ink-dim">{s.findings_count}</span>
              <span className="ml-auto text-[11px] text-ink-faint">
                {duration(s.started_at, s.finished_at, now)} · {relativeTime(s.started_at, now)}
              </span>
            </button>
          ))
        )}
      </section>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  to,
}: {
  icon: LucideIcon;
  label: string;
  value: number | undefined;
  to?: string;
}) {
  const body = (
    <div className="border border-line bg-surface p-4 transition-colors hover:border-line-soft">
      <div className="mb-2 flex items-center gap-2 text-[10px] uppercase tracking-widest text-ink-faint">
        <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
        {label}
      </div>
      {value === undefined ? (
        <SkeletonBlock className="h-7 w-12" />
      ) : (
        <div className="font-serif text-2xl text-ink">{value}</div>
      )}
    </div>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}
