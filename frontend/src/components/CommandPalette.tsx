import { AnimatePresence, motion } from "framer-motion";
import { Crosshair, CornerDownLeft, LayoutGrid, Play, ScanLine, Terminal } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { useToast } from "./Toast";
import type { ScanSummary, Target } from "../types";

interface Command {
  id: string;
  label: string;
  hint?: string;
  icon: LucideIcon;
  run: () => void | Promise<void>;
}

// Ctrl/Cmd+K console: jump anywhere or act without leaving the keyboard.
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [targets, setTargets] = useState<Target[]>([]);
  const [scans, setScans] = useState<ScanSummary[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  // Load fresh data each time the palette opens.
  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    Promise.all([api.listTargets().catch(() => []), api.listScans().catch(() => [])]).then(([t, s]) => {
      setTargets(t);
      setScans(s);
    });
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);

  const commands = useMemo<Command[]>(() => {
    const go = (to: string) => () => {
      onClose();
      navigate(to);
    };
    const nav: Command[] = [
      { id: "nav-overview", label: "Go to Overview", icon: LayoutGrid, run: go("/") },
      { id: "nav-targets", label: "Go to Targets", icon: Crosshair, run: go("/targets") },
      { id: "nav-scans", label: "Go to Scans", icon: ScanLine, run: go("/scans") },
    ];
    const startScans: Command[] = targets.map((t) => ({
      id: `scan-${t.id}`,
      label: `Start scan · ${t.name}`,
      hint: t.base_url,
      icon: Play,
      run: async () => {
        onClose();
        try {
          const scan = await api.startScan(t.id);
          toast.push("success", `Scan started against ${t.name}.`);
          navigate(`/scans/${scan.id}`);
        } catch (e) {
          toast.push("error", (e as Error).message);
        }
      },
    }));
    const openScans: Command[] = scans.slice(0, 10).map((s) => ({
      id: `open-${s.id}`,
      label: `Open scan ${s.id.slice(0, 8)} · ${s.target_name}`,
      hint: `${s.status} · ${s.findings_count} findings`,
      icon: ScanLine,
      run: go(`/scans/${s.id}`),
    }));
    return [...nav, ...startScans, ...openScans];
  }, [targets, scans, navigate, onClose, toast]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((c) => `${c.label} ${c.hint ?? ""}`.toLowerCase().includes(q));
  }, [commands, query]);

  useEffect(() => {
    if (active >= filtered.length) setActive(0);
  }, [filtered, active]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      filtered[active]?.run();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          onMouseDown={onClose}
        >
          {/* Solid scrim — no blur/glass, on-brand. */}
          <div className="absolute inset-0 bg-base/85" />
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.99 }}
            transition={{ duration: 0.14 }}
            className="relative w-full max-w-xl border border-line bg-surface shadow-2xl"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
              <Terminal className="h-4 w-4 text-info" strokeWidth={1.75} />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Type a command — navigate, start a scan, open a scan…"
                className="flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-faint"
              />
              <kbd className="border border-line-soft px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-ink-faint">
                esc
              </kbd>
            </div>

            <div className="max-h-80 overflow-auto py-1">
              {filtered.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-ink-faint">No matching commands.</div>
              ) : (
                filtered.map((c, i) => {
                  const Icon = c.icon;
                  return (
                    <button
                      key={c.id}
                      onMouseEnter={() => setActive(i)}
                      onClick={() => c.run()}
                      className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs ${
                        i === active ? "bg-surface-2 text-ink" : "text-ink-dim"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0 text-ink-faint" strokeWidth={1.75} />
                      <span className="flex-1">{c.label}</span>
                      {c.hint && <span className="text-[10px] text-ink-faint">{c.hint}</span>}
                      {i === active && (
                        <CornerDownLeft className="h-3 w-3 text-info" strokeWidth={2} />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
