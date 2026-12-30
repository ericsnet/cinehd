export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function preloadImage(url: string): void {
  if (!url || typeof window === "undefined") return;
  const image = new Image();
  image.decoding = "async";
  image.src = url;
}

/**
 * Wait until the App Router has committed the new URL, or bail out after a
 * short timeout so a slow navigation never freezes the View Transition.
 */
export function waitForPathChange(before: string, timeout = 520): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve();
      return;
    }
    let interval = 0;
    let timer = 0;
    let settled = false;
    const current = () => `${window.location.pathname}${window.location.search}`;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (interval) window.clearInterval(interval);
      if (timer) window.clearTimeout(timer);
      resolve();
    };
    const started = performance.now();
    const check = () => {
      if (current() !== before || performance.now() - started >= timeout) finish();
    };
    interval = window.setInterval(check, 40);
    timer = window.setTimeout(finish, timeout + 30);
    check();
  });
}
