import { Check, Copy } from "lucide-react";
import { useState } from "react";

// Copies text to the clipboard with a brief confirmation (icon swap, no emoji).
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      /* clipboard unavailable (e.g. insecure context) — fail quietly */
    }
  }

  return (
    <button
      onClick={copy}
      className="inline-flex items-center gap-1 border border-line-soft bg-surface px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-ink-faint hover:border-info hover:text-info"
      title={`Copy ${label}`}
    >
      {copied ? (
        <Check className="h-3 w-3 text-info" strokeWidth={2} />
      ) : (
        <Copy className="h-3 w-3" strokeWidth={1.75} />
      )}
      {copied ? "copied" : label}
    </button>
  );
}
