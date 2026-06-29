// Human-friendly time helpers for the console.

export function relativeTime(iso: string | null, now: number = Date.now()): string {
  if (!iso) return "—";
  const t = new Date(iso).getTime();
  const diff = now - t;
  if (diff < 0) return "just now";
  const s = Math.floor(diff / 1000);
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}

export function duration(fromIso: string, toIso: string | null, now: number = Date.now()): string {
  const start = new Date(fromIso).getTime();
  const end = toIso ? new Date(toIso).getTime() : now;
  const ms = Math.max(0, end - start);
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(s < 10 ? 1 : 0)}s`;
  const m = Math.floor(s / 60);
  const rem = Math.floor(s % 60);
  return `${m}m ${String(rem).padStart(2, "0")}s`;
}

export function absoluteTime(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString() : "—";
}
