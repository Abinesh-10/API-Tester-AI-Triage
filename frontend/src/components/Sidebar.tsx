import { Crosshair, LayoutGrid, ScanLine, ShieldAlert, Terminal } from "lucide-react";
import { NavLink } from "react-router-dom";
import { SEVERITY_ORDER } from "../lib/severity";
import type { Severity, Stats } from "../types";
import { NodeIcon } from "./NodeIcon";

const SEV_DOT: Record<Severity, string> = {
  critical: "bg-critical",
  high: "bg-high",
  medium: "bg-medium",
  low: "bg-low",
  info: "bg-info",
};

export function Sidebar({
  triageEnabled,
  stats,
  onOpenCommand,
}: {
  triageEnabled: boolean | null;
  stats: Stats | null;
  onOpenCommand: () => void;
}) {
  const nav = [
    { to: "/", label: "Overview", icon: LayoutGrid, count: null, end: true },
    { to: "/targets", label: "Targets", icon: Crosshair, count: stats?.targets ?? null, end: false },
    { to: "/scans", label: "Scans", icon: ScanLine, count: stats?.scans ?? null, end: false },
  ];

  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-line bg-surface">
      <div className="flex items-center gap-2 border-b border-line px-4 py-4">
        <ShieldAlert className="h-5 w-5 text-info" strokeWidth={1.75} />
        <div>
          <div className="font-serif text-sm font-semibold leading-tight text-ink">API Scanner</div>
          <div className="text-[10px] uppercase tracking-widest text-ink-faint">triage console</div>
        </div>
      </div>

      <div className="px-3 pt-3">
        <button
          onClick={onOpenCommand}
          className="flex w-full items-center gap-2 border border-line-soft bg-base px-2.5 py-1.5 text-xs text-ink-dim hover:border-info hover:text-ink"
        >
          <Terminal className="h-3.5 w-3.5 text-ink-faint" strokeWidth={1.75} />
          <span className="flex-1 text-left">Command</span>
          <kbd className="border border-line-soft px-1 py-0.5 text-[9px] uppercase tracking-wider text-ink-faint">
            Ctrl K
          </kbd>
        </button>
      </div>

      <nav className="flex flex-col py-2">
        {nav.map(({ to, label, icon: Icon, count, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex items-center gap-2.5 border-l-2 px-4 py-2.5 text-xs uppercase tracking-wide transition-colors ${
                isActive
                  ? "border-info bg-surface-2 text-ink"
                  : "border-transparent text-ink-dim hover:bg-surface-2 hover:text-ink"
              }`
            }
          >
            <Icon className="h-4 w-4" strokeWidth={1.75} />
            <span className="flex-1">{label}</span>
            {count !== null && <span className="font-mono text-[11px] text-ink-faint">{count}</span>}
          </NavLink>
        ))}
      </nav>

      {/* Compact severity glance across all findings. */}
      <div className="border-t border-line-soft px-4 py-3">
        <div className="mb-2 text-[10px] uppercase tracking-widest text-ink-faint">
          findings · {stats?.findings ?? 0}
        </div>
        <div className="space-y-1">
          {SEVERITY_ORDER.map((s) => (
            <div key={s} className="flex items-center gap-2 text-[11px]">
              <span className={`h-2 w-2 ${SEV_DOT[s]}`} />
              <span className="flex-1 capitalize text-ink-dim">{s}</span>
              <span className="font-mono text-ink-faint">{stats?.severity[s] ?? 0}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-auto border-t border-line px-4 py-3 text-[10px] leading-relaxed text-ink-faint">
        <div className="flex items-center gap-1.5">
          <NodeIcon on={triageEnabled === true} />
          AI triage {triageEnabled === null ? "…" : triageEnabled ? "online" : "offline"}
        </div>
        <p className="mt-2">Authorised targets only — your own apps or deliberately vulnerable practice targets.</p>
      </div>
    </aside>
  );
}
