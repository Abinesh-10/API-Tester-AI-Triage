import { Crosshair, Play, Plus, ServerCrash } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { EmptyState } from "../components/EmptyState";
import { SkeletonRows } from "../components/Skeleton";
import { useToast } from "../components/Toast";
import { relativeTime } from "../lib/format";
import type { Target } from "../types";

const METHOD_CLASS: Record<string, string> = {
  GET: "text-info",
  POST: "text-medium",
  PUT: "text-medium",
  PATCH: "text-medium",
  DELETE: "text-high",
};

export function TargetsPage() {
  const [targets, setTargets] = useState<Target[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [starting, setStarting] = useState<string | null>(null);
  const navigate = useNavigate();
  const toast = useToast();

  const load = () =>
    api
      .listTargets()
      .then((t) => {
        setTargets(t);
        setError(null);
      })
      .catch((e) => {
        setError(e.message);
        setTargets([]);
      });

  useEffect(() => {
    document.title = "Targets · API Scanner";
    load();
  }, []);

  async function startScan(targetId: string) {
    setStarting(targetId);
    try {
      const scan = await api.startScan(targetId);
      toast.push("success", "Scan started.");
      navigate(`/scans/${scan.id}`);
    } catch (e) {
      toast.push("error", (e as Error).message);
      setStarting(null);
    }
  }

  return (
    <div className="p-6">
      <header className="mb-5 flex items-end justify-between border-b border-line pb-4">
        <div>
          <h1 className="text-xl text-ink">Targets</h1>
          <p className="mt-1 text-xs text-ink-dim">Configured scan targets. Authorised systems only.</p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="flex items-center gap-1.5 border border-line bg-surface px-3 py-1.5 text-xs uppercase tracking-wide text-ink-dim hover:border-info hover:text-ink"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2} />
          New target
        </button>
      </header>

      {showForm && (
        <NewTargetForm
          onCreated={() => {
            setShowForm(false);
            toast.push("success", "Target created.");
            load();
          }}
          onError={(m) => toast.push("error", m)}
        />
      )}

      <div className="border border-line">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-line text-[10px] uppercase tracking-widest text-ink-faint">
              <th className="px-3 py-2 font-medium">Name</th>
              <th className="px-3 py-2 font-medium">Base URL</th>
              <th className="px-3 py-2 font-medium">Methods</th>
              <th className="px-3 py-2 font-medium">Auth</th>
              <th className="px-3 py-2 font-medium">Scans</th>
              <th className="px-3 py-2 font-medium">Added</th>
              <th className="px-3 py-2 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {targets?.map((t) => (
              <tr key={t.id} className="border-b border-line-soft last:border-0 hover:bg-surface">
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-2 text-ink">
                    <Crosshair className="h-3.5 w-3.5 text-ink-faint" strokeWidth={1.75} />
                    {t.name}
                  </div>
                </td>
                <td className="px-3 py-2.5 text-ink-dim">{t.base_url}</td>
                <td className="px-3 py-2.5">
                  <MethodChips endpoints={t.endpoints} />
                </td>
                <td className="px-3 py-2.5 text-ink-dim">{t.auth ? "configured" : "—"}</td>
                <td className="px-3 py-2.5 text-ink-dim">{t.scan_count ?? 0}</td>
                <td className="px-3 py-2.5 text-ink-faint">{relativeTime(t.created_at)}</td>
                <td className="px-3 py-2.5 text-right">
                  <button
                    onClick={() => startScan(t.id)}
                    disabled={starting === t.id}
                    className="inline-flex items-center gap-1.5 border border-line bg-surface-2 px-2.5 py-1 text-[11px] uppercase tracking-wide text-info hover:border-info disabled:opacity-50"
                  >
                    <Play className="h-3 w-3" strokeWidth={2} />
                    {starting === t.id ? "starting…" : "scan"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {targets === null && <SkeletonRows rows={3} cols={5} />}
        {targets && targets.length === 0 && error && (
          <EmptyState
            icon={ServerCrash}
            tone="error"
            title="Can't reach the API"
            message="Targets couldn't be loaded. Start the backend on port 4000, then refresh."
          />
        )}
        {targets && targets.length === 0 && !error && (
          <EmptyState
            icon={Crosshair}
            title="No targets configured"
            message="Add a target to scan, or run the backend migration to seed the local Juice Shop target."
            action={
              <button
                onClick={() => setShowForm(true)}
                className="border border-info bg-surface-2 px-3 py-1.5 text-xs uppercase tracking-wide text-info hover:bg-info hover:text-base"
              >
                New target
              </button>
            }
          />
        )}
      </div>
    </div>
  );
}

function MethodChips({ endpoints }: { endpoints: Target["endpoints"] }) {
  const counts = endpoints.reduce<Record<string, number>>((acc, e) => {
    const m = e.method.toUpperCase();
    acc[m] = (acc[m] ?? 0) + 1;
    return acc;
  }, {});
  const order = ["GET", "POST", "PUT", "PATCH", "DELETE"];
  const keys = Object.keys(counts).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return (
    <div className="flex flex-wrap gap-1">
      {keys.map((m) => (
        <span
          key={m}
          className={`border border-line-soft px-1 py-0.5 text-[9px] uppercase tracking-wider ${METHOD_CLASS[m] ?? "text-ink-dim"}`}
        >
          {m} {counts[m]}
        </span>
      ))}
    </div>
  );
}

function NewTargetForm({
  onCreated,
  onError,
}: {
  onCreated: () => void;
  onError: (m: string) => void;
}) {
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [endpointsText, setEndpointsText] = useState("GET /api/health\nGET /api/users");
  const [submitting, setSubmitting] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const endpoints = endpointsText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line) => {
          const [method, ...rest] = line.split(/\s+/);
          return { method: method.toUpperCase(), path: rest.join(" ") || "/" };
        });
      await api.createTarget({ name, base_url: baseUrl, endpoints });
      onCreated();
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  const field = "w-full border border-line bg-base px-2.5 py-1.5 text-xs text-ink outline-none focus:border-info";
  const label = "mb-1 block text-[10px] uppercase tracking-widest text-ink-faint";

  return (
    <form onSubmit={submit} className="mb-5 border border-line bg-surface p-4">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div>
          <label className={label}>Name</label>
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div>
          <label className={label}>Base URL</label>
          <input
            className={field}
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder="http://localhost:3000"
            required
          />
        </div>
      </div>
      <div className="mt-3">
        <label className={label}>Endpoints — one "METHOD /path" per line</label>
        <textarea
          className={`${field} h-28 resize-y`}
          value={endpointsText}
          onChange={(e) => setEndpointsText(e.target.value)}
        />
      </div>
      <div className="mt-3 flex gap-2">
        <button
          type="submit"
          disabled={submitting}
          className="border border-info bg-surface-2 px-3 py-1.5 text-xs uppercase tracking-wide text-info hover:bg-info hover:text-base disabled:opacity-50"
        >
          {submitting ? "creating…" : "create target"}
        </button>
      </div>
      <p className="mt-2 text-[10px] text-ink-faint">
        For auth-dependent checks (broken auth, IDOR, JWT), use the pre-seeded Juice Shop target, which carries
        login + two test-account config.
      </p>
    </form>
  );
}
