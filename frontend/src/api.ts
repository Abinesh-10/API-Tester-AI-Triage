import type { Finding, ScanDetail, ScanSummary, Stats, Target } from "./types";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      if (body?.error) message = body.error;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => req<{ ok: boolean; triageEnabled: boolean }>("/health"),
  stats: () => req<Stats>("/stats"),

  listTargets: () => req<Target[]>("/targets"),
  getTarget: (id: string) => req<Target>(`/targets/${id}`),
  createTarget: (body: unknown) =>
    req<Target>("/targets", { method: "POST", body: JSON.stringify(body) }),

  listScans: () => req<ScanSummary[]>("/scans"),
  getScan: (id: string) => req<ScanDetail>(`/scans/${id}`),
  getFindings: (id: string) => req<Finding[]>(`/scans/${id}/findings`),
  startScan: (targetId: string) =>
    req<{ id: string }>("/scans", {
      method: "POST",
      body: JSON.stringify({ target_id: targetId }),
    }),
  triageScan: (id: string) =>
    req<{ triaged: number }>(`/scans/${id}/triage`, { method: "POST" }),

  reportUrl: (id: string) => `/api/scans/${id}/report.pdf`,
};
