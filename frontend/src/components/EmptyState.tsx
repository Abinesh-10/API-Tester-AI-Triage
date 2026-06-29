import type { LucideIcon } from "lucide-react";

// Intentional empty/error state — distinguishes "no data" from "can't reach API"
// so a blank screen never looks broken.
export function EmptyState({
  icon: Icon,
  title,
  message,
  tone = "neutral",
  action,
}: {
  icon: LucideIcon;
  title: string;
  message?: string;
  tone?: "neutral" | "error";
  action?: React.ReactNode;
}) {
  const ring = tone === "error" ? "border-critical text-critical" : "border-line text-ink-faint";
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className={`mb-3 flex h-11 w-11 items-center justify-center border ${ring}`}>
        <Icon className="h-5 w-5" strokeWidth={1.5} />
      </div>
      <div className="text-sm text-ink">{title}</div>
      {message && <div className="mt-1 max-w-sm text-xs leading-relaxed text-ink-faint">{message}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
