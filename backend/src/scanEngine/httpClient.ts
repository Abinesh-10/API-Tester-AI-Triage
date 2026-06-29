import type { HttpEvidence } from "../types";

const MAX_BODY_BYTES = 64 * 1024; // cap stored evidence body size

export interface ProbeOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string | null;
  timeoutMs?: number;
}

// Performs a single HTTP exchange and returns the EXACT request/response as
// evidence. This is the only place network requests originate; every check
// builds its findings from the value returned here. Nothing is synthesized.
export async function probe(
  url: string,
  opts: ProbeOptions = {}
): Promise<HttpEvidence> {
  const method = (opts.method ?? "GET").toUpperCase();
  const headers = opts.headers ?? {};
  const body = opts.body ?? null;
  const timeoutMs = opts.timeoutMs ?? 15000;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = Date.now();

  try {
    const res = await fetch(url, {
      method,
      headers,
      body: body ?? undefined,
      signal: controller.signal,
      redirect: "manual",
    });

    const respHeaders: Record<string, string> = {};
    res.headers.forEach((value, key) => {
      respHeaders[key] = value;
    });

    const raw = await res.text();
    const truncated = raw.length > MAX_BODY_BYTES;
    const storedBody = truncated ? raw.slice(0, MAX_BODY_BYTES) : raw;

    return {
      request: { method, url, headers, body },
      response: {
        status: res.status,
        statusText: res.statusText,
        headers: respHeaders,
        body: storedBody,
        bodyTruncated: truncated,
        timeMs: Date.now() - start,
      },
    };
  } catch (err) {
    // Record the failed exchange as evidence too (status 0). A check decides
    // whether a transport failure is meaningful; it is never a "finding" on its own.
    const message = err instanceof Error ? err.message : String(err);
    return {
      request: { method, url, headers, body },
      response: {
        status: 0,
        statusText: "REQUEST_FAILED",
        headers: {},
        body: message,
        bodyTruncated: false,
        timeMs: Date.now() - start,
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

// Reads a dot-path (e.g. "authentication.token") from a parsed JSON value.
export function readJsonPath(value: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc && typeof acc === "object" && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, value);
}

export function joinUrl(baseUrl: string, path: string): string {
  const b = baseUrl.replace(/\/+$/, "");
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${b}${p}`;
}
