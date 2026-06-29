import { useEffect, useState } from "react";

// Returns a timestamp that ticks every `ms`, for live elapsed counters. Pass
// active=false to stop ticking (e.g. once a scan has finished).
export function useNow(active: boolean, ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [active, ms]);
  return now;
}
