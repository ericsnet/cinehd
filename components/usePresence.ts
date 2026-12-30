"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Keeps an element mounted while its exit animation plays.
 * `mounted` controls rendering; `exiting` is true during the leave phase.
 */
export function usePresence(open: boolean, exitMs = 180) {
  const [mounted, setMounted] = useState(open);
  const timerRef = useRef<number>(0);

  useEffect(() => {
    window.clearTimeout(timerRef.current);
    if (open) {
      setMounted(true);
      return;
    }
    timerRef.current = window.setTimeout(() => setMounted(false), exitMs);
    return () => window.clearTimeout(timerRef.current);
  }, [open, exitMs]);

  return { mounted, exiting: mounted && !open };
}
