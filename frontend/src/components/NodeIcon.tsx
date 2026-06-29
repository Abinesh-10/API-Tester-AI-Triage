// Small square status indicator (no emoji). Teal when on, faint when off.
export function NodeIcon({ on }: { on: boolean }) {
  return (
    <span
      className={`inline-block h-2 w-2 ${on ? "bg-info" : "bg-ink-faint"}`}
      aria-hidden
    />
  );
}
