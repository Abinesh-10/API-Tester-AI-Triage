// Loading placeholders that match the table rhythm. A slow pulse only (honours
// reduced-motion via the global CSS rule).
export function SkeletonRows({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-4 border-b border-line-soft px-3 py-3 last:border-0">
          {Array.from({ length: cols }).map((_, c) => (
            <div
              key={c}
              className="h-3 animate-pulse bg-surface-2"
              style={{ width: c === cols - 1 ? "20%" : c === 0 ? "12%" : "28%" }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function SkeletonBlock({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse bg-surface-2 ${className}`} />;
}
