import type { HttpEvidence } from "../types";
import { CopyButton } from "./CopyButton";

function HeaderRows({ headers }: { headers: Record<string, string> }) {
  const entries = Object.entries(headers);
  if (entries.length === 0) return <div className="text-ink-faint">(none)</div>;
  return (
    <>
      {entries.map(([k, v]) => (
        <div key={k} className="break-all">
          <span className="text-info">{k}</span>
          <span className="text-ink-faint">: </span>
          <span className="text-ink-dim">{v}</span>
        </div>
      ))}
    </>
  );
}

// Line-numbered body, like an evidence log / case file.
function Body({ text, empty }: { text: string; empty: string }) {
  if (!text) return <div className="border border-line-soft bg-surface p-2 text-[11px] text-ink-faint">{empty}</div>;
  const lines = text.split("\n");
  return (
    <div className="max-h-72 overflow-auto border border-line-soft bg-surface">
      <table className="w-full border-collapse">
        <tbody>
          {lines.map((line, i) => (
            <tr key={i} className="align-top">
              <td className="select-none border-r border-line-soft px-2 text-right text-[10px] leading-5 text-ink-faint">
                {i + 1}
              </td>
              <td className="whitespace-pre-wrap break-all px-2 text-[11px] leading-5 text-ink-dim">
                {line || " "}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Builds a reproducible cURL command from the captured request.
function toCurl(req: HttpEvidence["request"]): string {
  const parts = [`curl -i -X ${req.method} '${req.url}'`];
  for (const [k, v] of Object.entries(req.headers)) {
    parts.push(`  -H '${k}: ${String(v).replace(/'/g, "'\\''")}'`);
  }
  if (req.body) parts.push(`  --data '${req.body.replace(/'/g, "'\\''")}'`);
  return parts.join(" \\\n");
}

// Renders the exact captured request/response. Verbatim evidence — never a
// synthesized description.
export function EvidenceViewer({ evidence }: { evidence: HttpEvidence }) {
  const { request, response } = evidence;
  const statusClass =
    response.status === 0
      ? "text-critical"
      : response.status < 300
        ? "text-info"
        : response.status < 400
          ? "text-medium"
          : "text-high";

  return (
    <div className="grid grid-cols-1 gap-px bg-line lg:grid-cols-2">
      <section className="bg-base p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-widest text-ink-faint">Request</span>
          <CopyButton text={toCurl(request)} label="as cURL" />
        </div>
        <div className="text-xs">
          <span className="text-ink">{request.method}</span>{" "}
          <span className="break-all text-ink-dim">{request.url}</span>
        </div>
        <div className="mt-2 text-[11px]">
          <HeaderRows headers={request.headers} />
        </div>
        {request.body && (
          <div className="mt-2">
            <Body text={request.body} empty="(no body)" />
          </div>
        )}
      </section>

      <section className="bg-base p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-widest text-ink-faint">Response</span>
          <CopyButton text={response.body} label="body" />
        </div>
        <div className="text-xs">
          <span className={statusClass}>
            {response.status} {response.statusText}
          </span>{" "}
          <span className="text-ink-faint">· {response.timeMs} ms</span>
        </div>
        <div className="mt-2 text-[11px]">
          <HeaderRows headers={response.headers} />
        </div>
        <div className="mt-2">
          <Body
            text={response.body + (response.bodyTruncated ? "\n…[truncated]" : "")}
            empty="(empty body)"
          />
        </div>
      </section>
    </div>
  );
}
