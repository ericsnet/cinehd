"use client";

import { useEffect } from "react";

const CHUNK_ERROR =
  /ChunkLoadError|Loading chunk [\w-]+ failed|Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i;
const RELOAD_KEY = "nodo:chunk-reload";

function reloadOnce() {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < 10000) return;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {}
  window.location.reload();
}

function describe(value: unknown): string {
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value).slice(0, 800);
  } catch {
    return String(value);
  }
}

function report(message: string, stack: string) {
  try {
    const body = JSON.stringify({
      message: message.slice(0, 800),
      stack: stack.slice(0, 3000),
      url: window.location.href.slice(0, 500),
      ua: navigator.userAgent.slice(0, 300),
    });
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/peliculas/api/client-error", new Blob([body], { type: "application/json" }));
      return;
    }
    void fetch("/peliculas/api/client-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

export function ClientGuard() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      const text = `${event.message || ""} ${describe(event.error)}`;
      if (CHUNK_ERROR.test(text)) {
        event.preventDefault();
        reloadOnce();
        return;
      }
      if (!text.trim()) return;
      if (/ResizeObserver loop|Script error\.?/i.test(text)) return;
      report(text, event.error?.stack || `${event.filename || ""}:${event.lineno || 0}`);
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const text = describe(event.reason);
      if (CHUNK_ERROR.test(text)) {
        event.preventDefault();
        reloadOnce();
        return;
      }
      const stack =
        event.reason && typeof event.reason === "object" && "stack" in event.reason
          ? String((event.reason as { stack?: unknown }).stack || "")
          : "";
      report(text, stack);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
