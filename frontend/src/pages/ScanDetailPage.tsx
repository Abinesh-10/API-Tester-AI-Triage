import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FileDown,
  Inbox,
  Loader2,
  RotateCw,
  Search,
  ServerCrash,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { api } from "../api";
import { CopyButton } from "../components/CopyButton";
import { EmptyState } from "../components/EmptyState";
import { EvidenceViewer } from "../components/EvidenceViewer";
import { SeverityBadge } from "../components/SeverityBadge";
import { SeverityBar } from "../components/SeverityBar";
import { SkeletonBlock, SkeletonRows } from "../components/Skeleton";
import { useToast } from "../components/Toast";
import { duration } from "../lib/format";
import { rankSeverity, SEVERITY_ORDER } from "../lib/severity";
import { useNow } from "../lib/useNow";
import type { Finding, ScanDetail, Severity } from "../types";

const TOTAL_CHECKS = 5; // matches the scan engine's registered checks
type SortMode = "sev_desc" | "sev_asc" | "endpoint" | "check";

function effSeverity(f: Finding): Severity {
  return f.triage_severity ?? f.base_severity;
}

export function ScanDetailPage({ triageEnabled }: { triageEnabled: boolean | null }) {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const toast = useToast();
  const [scan, setScan] = useState<ScanDetail | null>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [triaging, setTriaging] = useState(false);

  // Filter / sort / expand state.
  const [search, setSearch] = useState("");
  const [sevFilter, setSevFilter] = useState<Set<Severity>>(new Set(SEVERITY_ORDER));
  const [checkFilter, setCheckFilter] = useState<string>("all");
  const [sortMode, setSortMode] = useState<SortMode>("sev_desc");
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  const searchRef = useRef<HTMLInputElement>(null);

  async function load() {
    if (!id) return;
    try {
      const [s, f] = await Promise.all([api.getScan(id), api.getFindings(id)]);
      setScan(s);
      setFindings(f);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoaded(true);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const polling = scan?.status === "queued" || scan?.status === "running";
  const now = useNow(polling);
  useEffect(() => {
    if (!polling) return;
    const t = setInterval(load, 2500);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [polling, id]);

  async function runTriage() {
    if (!id) return;
    setTriaging(true);
    try {
      const res = await api.triageScan(id);
      await load();
      toast.push(
        res.triaged > 0 ? "success" : "info",
        res.triaged > 0 ? `Triaged ${res.triaged} finding(s).` : "Nothing left to triage."
      );
    } catch (e) {
      toast.push("error", (e as Error).message);
    } finally {
      setTriaging(false);
    }
  }

  const counts = useMemo(() => {
    const c: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    for (const f of findings) c[effSeverity(f)]++;
    return c;
  }, [findings]);

  const checkIds = useMemo(
    () => Array.from(new Set(findings.map((f) => f.check_id))).sort(),
    [findings]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = findings.filter((f) => {
      if (!sevFilter.has(effSeverity(f))) return false;
      if (checkFilter !== "all" && f.check_id !== checkFilter) return false;
      if (q && !`${f.title} ${f.endpoint} ${f.detail}`.toLowerCase().includes(q)) return false;
      return true;
    });
    list.sort((a, b) => {
      switch (sortMode) {
        case "sev_asc":
          return rankSeverity(effSeverity(b)) - rankSeverity(effSeverity(a));
        case "endpoint":
          return a.endpoint.localeCompare(b.endpoint);
        case "check":
          return a.check_id.localeCompare(b.check_id);
        default:
          return rankSeverity(effSeverity(a)) - rankSeverity(effSeverity(b));
      }
    });
    return list;
  }, [findings, search, sevFilter, checkFilter, sortMode]);

  const untriaged = findings.filter((f) => !f.triage_severity).length;
  const allVisibleOpen = visible.length > 0 && visible.every((f) => openIds.has(f.id));

  function toggleOne(fid: string) {
    setOpenIds((prev) => {
      const next = new Set(prev);
      next.has(fid) ? next.delete(fid) : next.add(fid);
      return next;
    });
  }
  function toggleAll() {
    setOpenIds(allVisibleOpen ? new Set() : new Set(visible.map((f) => f.id)));
  }
  function toggleSev(s: Severity) {
    setSevFilter((prev) => {
      const next = new Set(prev);
      next.has(s) ? next.delete(s) : next.add(s);
      return next;
    });
  }

  // Keep the tab title in sync with the scan being viewed.
  useEffect(() => {
    document.title = scan ? `${scan.target_name} · scan ${scan.id.slice(0, 8)}` : "Scan · API Scanner";
  }, [scan]);

  // Deep link: /scans/:id#finding-<id> auto-opens and scrolls to that finding.
  useEffect(() => {
    if (!location.hash.startsWith("#finding-")) return;
    const fid = location.hash.slice("#finding-".length);
    if (!findings.some((f) => f.id === fid)) return;
    setOpenIds((prev) => new Set(prev).add(fid));
    requestAnimationFrame(() =>
      document.getElementById(`finding-${fid}`)?.scrollIntoView({ behavior: "smooth", block: "start" })
    );
  }, [findings, location.hash]);

  // Console-style keyboard shortcuts: "/" focuses the filter, "e" expands/collapses all.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const el = e.target as HTMLElement | null;
      const typing = !!el && ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Escape" && el === searchRef.current) {
        searchRef.current?.blur();
      } else if ((e.key === "e" || e.key === "E") && !typing) {
        e.preventDefault();
        toggleAll();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allVisibleOpen, visible]);

  // --- Loading / connection states ---
  if (!loaded) {
    return (
      <div className="p-6">
        <SkeletonBlock className="mb-4 h-6 w-64" />
        <SkeletonRows rows={6} />
      </div>
    );
  }
  if (!scan) {
    return (
      <div className="p-6">
        <BackLink />
        <div className="border border-line">
          <EmptyState
            icon={ServerCrash}
            tone="error"
            title="Can't load this scan"
            message={error ?? "The API did not respond. Make sure the backend is running on port 4000."}
            action={<RetryButton onClick={load} />}
          />
        </div>
      </div>
    );
  }

  const checksDone = scan.check_log.length;

  return (
    <div className="p-6">
      <BackLink />

      <header className="mb-5 border-b border-line pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl text-ink">{scan.target_name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-ink-dim">
              <span className="text-info">{scan.id.slice(0, 8)}</span>
              <span>{scan.base_url}</span>
              <StatusPill status={scan.status} />
              <span className="text-ink-faint">
                {polling ? "elapsed " : "took "}
                {duration(scan.started_at, scan.finished_at, now)}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={runTriage}
              disabled={!triageEnabled || triaging || untriaged === 0}
              title={!triageEnabled ? "Set ANTHROPIC_API_KEY to enable triage" : undefined}
              className="inline-flex items-center gap-1.5 border border-line bg-surface px-3 py-1.5 text-xs uppercase tracking-wide text-ink-dim hover:border-info hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
            >
              {triaging ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
              ) : (
                <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
              {triaging ? "triaging…" : `AI triage${untriaged > 0 ? ` (${untriaged})` : ""}`}
            </button>
            <a
              href={api.reportUrl(scan.id)}
              className="inline-flex items-center gap-1.5 border border-line bg-surface px-3 py-1.5 text-xs uppercase tracking-wide text-ink-dim hover:border-info hover:text-ink"
            >
              <FileDown className="h-3.5 w-3.5" strokeWidth={1.75} /> export pdf
            </a>
          </div>
        </div>

        {polling && (
          <div className="mt-3">
            <div className="mb-1 flex justify-between text-[10px] uppercase tracking-widest text-ink-faint">
              <span>running checks</span>
              <span>
                {checksDone}/{TOTAL_CHECKS}
              </span>
            </div>
            <div className="h-1 w-full bg-surface-2">
              <motion.div
                className="h-1 bg-info"
                initial={false}
                animate={{ width: `${(checksDone / TOTAL_CHECKS) * 100}%` }}
                transition={{ duration: 0.3 }}
              />
            </div>
          </div>
        )}
      </header>

      {scan.error && (
        <div className="mb-4 border border-critical bg-surface px-3 py-2 text-xs text-critical">
          Scan failed: {scan.error}
        </div>
      )}

      <div className="mb-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="border border-line bg-surface p-4 lg:col-span-1">
          <div className="mb-3 text-[10px] uppercase tracking-widest text-ink-faint">
            Severity (effective)
          </div>
          <SeverityBar counts={counts} />
          <div className="mt-3 space-y-1.5">
            {SEVERITY_ORDER.map((s) => (
              <div key={s} className="flex items-center justify-between">
                <SeverityBadge severity={s} />
                <span className="font-mono text-sm text-ink">{counts[s]}</span>
              </div>
            ))}
            <div className="flex items-center justify-between border-t border-line-soft pt-1.5">
              <span className="text-[10px] uppercase tracking-widest text-ink-faint">Total</span>
              <span className="font-mono text-sm text-ink">{findings.length}</span>
            </div>
          </div>
        </section>

        <section className="border border-line bg-surface p-4 lg:col-span-2">
          <div className="mb-3 text-[10px] uppercase tracking-widest text-ink-faint">
            Check execution log
          </div>
          {scan.check_log.length === 0 ? (
            <div className="text-xs text-ink-faint">{polling ? "checks running…" : "no checks recorded"}</div>
          ) : (
            <div className="space-y-1.5 text-xs">
              {scan.check_log.map((c) => (
                <div key={c.check_id} className="flex items-baseline gap-2">
                  <span
                    className={
                      c.status === "ran"
                        ? "text-info"
                        : c.status === "skipped"
                          ? "text-medium"
                          : "text-critical"
                    }
                  >
                    [{c.status}]
                  </span>
                  <span className="text-ink">{c.check_id}</span>
                  <span className="text-ink-faint">— {c.message}</span>
                  {c.findings_count > 0 && (
                    <span className="ml-auto font-mono text-ink-dim">{c.findings_count}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Findings */}
      <section className="border border-line">
        <div className="sticky top-0 z-20">
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface px-3 py-2">
          <span className="text-[10px] uppercase tracking-widest text-ink-faint">
            Findings · {visible.length}
            {visible.length !== findings.length && <span> / {findings.length}</span>}
          </span>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 border border-line-soft bg-base px-2">
              <Search className="h-3 w-3 text-ink-faint" strokeWidth={1.75} />
              <input
                ref={searchRef}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="filter findings  /"
                className="w-40 bg-transparent py-1 text-xs text-ink outline-none placeholder:text-ink-faint"
              />
            </div>

            <select
              value={checkFilter}
              onChange={(e) => setCheckFilter(e.target.value)}
              className="border border-line-soft bg-base px-2 py-1 text-xs text-ink-dim outline-none focus:border-info"
            >
              <option value="all">all checks</option>
              {checkIds.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="border border-line-soft bg-base px-2 py-1 text-xs text-ink-dim outline-none focus:border-info"
            >
              <option value="sev_desc">severity ↓</option>
              <option value="sev_asc">severity ↑</option>
              <option value="endpoint">endpoint</option>
              <option value="check">check</option>
            </select>

            <button
              onClick={toggleAll}
              disabled={visible.length === 0}
              title="expand / collapse all (e)"
              className="inline-flex items-center gap-1 border border-line-soft bg-base px-2 py-1 text-xs text-ink-dim hover:border-info hover:text-ink disabled:opacity-40"
            >
              {allVisibleOpen ? (
                <ChevronsDownUp className="h-3.5 w-3.5" strokeWidth={1.75} />
              ) : (
                <ChevronsUpDown className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
              {allVisibleOpen ? "collapse" : "expand"}
            </button>
          </div>
        </div>

        {/* Severity filter chips */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line-soft bg-surface px-3 py-2">
          {SEVERITY_ORDER.map((s) => {
            const active = sevFilter.has(s);
            return (
              <button
                key={s}
                onClick={() => toggleSev(s)}
                className={`border px-1.5 py-0.5 text-[10px] uppercase tracking-wider ${
                  active ? sevChip[s] : "border-line-soft text-ink-faint"
                }`}
              >
                {s} · {counts[s]}
              </button>
            );
          })}
        </div>
        </div>

        {findings.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title={polling ? "Scanning for findings…" : "No findings recorded"}
            message={
              polling
                ? "Checks are running against the target."
                : "The scan completed and produced no findings from real evidence."
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState icon={Search} title="No findings match the current filters" />
        ) : (
          visible.map((f, i) => (
            <FindingRow
              key={f.id}
              finding={f}
              index={i}
              open={openIds.has(f.id)}
              onToggle={() => toggleOne(f.id)}
            />
          ))
        )}
      </section>
    </div>
  );
}

const sevChip: Record<Severity, string> = {
  critical: "border-critical text-critical",
  high: "border-high text-high",
  medium: "border-medium text-medium",
  low: "border-low text-low",
  info: "border-info text-info",
};

function BackLink() {
  return (
    <Link to="/scans" className="mb-3 inline-flex items-center gap-1.5 text-xs text-ink-dim hover:text-ink">
      <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} /> all scans
    </Link>
  );
}

function RetryButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-1.5 border border-line bg-surface px-3 py-1.5 text-xs uppercase tracking-wide text-ink-dim hover:border-info hover:text-ink"
    >
      <RotateCw className="h-3.5 w-3.5" strokeWidth={1.75} /> retry
    </button>
  );
}

function StatusPill({ status }: { status: ScanDetail["status"] }) {
  const cls =
    status === "completed"
      ? "text-info border-info"
      : status === "running" || status === "queued"
        ? "text-medium border-medium"
        : "text-critical border-critical";
  return (
    <span className={`inline-flex items-center gap-1 border px-1.5 py-0.5 text-[10px] uppercase tracking-wider ${cls}`}>
      {(status === "running" || status === "queued") && (
        <Loader2 className="h-2.5 w-2.5 animate-spin" strokeWidth={2.5} />
      )}
      {status}
    </span>
  );
}

function FindingRow({
  finding,
  index,
  open,
  onToggle,
}: {
  finding: Finding;
  index: number;
  open: boolean;
  onToggle: () => void;
}) {
  const sev = effSeverity(finding);
  const reconciled = finding.triage_severity && finding.triage_severity !== finding.base_severity;

  const deepLink = `${window.location.origin}${window.location.pathname}#finding-${finding.id}`;

  return (
    <motion.div
      id={`finding-${finding.id}`}
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.15, delay: Math.min(index * 0.02, 0.2) }}
      className="scroll-mt-24 border-b border-line-soft last:border-0"
    >
      <button onClick={onToggle} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-surface">
        <ChevronRight
          className={`h-3.5 w-3.5 shrink-0 text-ink-faint transition-transform ${open ? "rotate-90" : ""}`}
          strokeWidth={2}
        />
        <span className="font-mono text-[10px] text-ink-faint">F-{String(index + 1).padStart(3, "0")}</span>
        <SeverityBadge severity={sev} />
        <span className="flex-1 text-xs text-ink">{finding.title}</span>
        {reconciled && (
          <span className="hidden text-[10px] uppercase tracking-wider text-ink-faint lg:inline">
            scanner: {finding.base_severity}
          </span>
        )}
        <span className="hidden font-mono text-[11px] text-ink-dim md:inline">{finding.endpoint}</span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            <div className="space-y-4 bg-base px-3 py-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] text-ink-faint">
                  F-{String(index + 1).padStart(3, "0")} · {finding.check_id}
                </span>
                <CopyButton text={deepLink} label="link" />
              </div>
              <div className="text-xs leading-relaxed text-ink-dim">
                <span className="text-[10px] uppercase tracking-widest text-ink-faint">Observation</span>
                <p className="mt-1">{finding.detail}</p>
              </div>

              {finding.triage_severity ? (
                <div className="border-l-2 border-info bg-surface p-3">
                  <div className="mb-1 flex items-center gap-2 text-[10px] uppercase tracking-widest text-ink-faint">
                    <Sparkles className="h-3 w-3 text-info" strokeWidth={1.75} />
                    AI triage
                    {finding.triage_model && <span className="text-ink-faint">· {finding.triage_model}</span>}
                  </div>
                  {reconciled && (
                    <div className="mt-1 text-xs text-ink-dim">
                      <span className="text-ink-faint">Severity reconciled: </span>
                      scanner <span className="uppercase">{finding.base_severity}</span>
                      <span className="text-ink-faint"> → triage </span>
                      <span className="uppercase">{finding.triage_severity}</span>
                    </div>
                  )}
                  <TriageField label="Risk" value={finding.risk_explanation} />
                  <TriageField label="Severity reasoning" value={finding.reasoning} />
                  <TriageField label="Remediation" value={finding.remediation} />
                </div>
              ) : (
                <div className="border-l-2 border-line-soft bg-surface p-3 text-xs text-ink-faint">
                  Not yet triaged. Run AI triage to add severity reasoning and remediation for this finding.
                </div>
              )}

              <div>
                <div className="mb-2 text-[10px] uppercase tracking-widest text-ink-faint">Captured evidence</div>
                <EvidenceViewer evidence={finding.evidence} />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function TriageField({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="mt-2 text-xs leading-relaxed">
      <span className="text-ink-faint">{label}: </span>
      <span className="text-ink-dim">{value}</span>
    </div>
  );
}
