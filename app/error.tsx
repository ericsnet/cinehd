"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const isChunk = /ChunkLoadError|Loading chunk|dynamically imported module|Importing a module script/i.test(
    `${error?.name || ""} ${error?.message || ""}`,
  );

  useEffect(() => {
    console.error("[proxyhd] client error:", error);
    if (isChunk) {
      try {
        const last = Number(sessionStorage.getItem("nodo:chunk-reload") || 0);
        if (Date.now() - last >= 10000) {
          sessionStorage.setItem("nodo:chunk-reload", String(Date.now()));
          window.location.reload();
        }
      } catch {}
      return;
    }
    try {
      const body = JSON.stringify({
        message: `${error?.name || "Error"}: ${error?.message || ""}`.slice(0, 800),
        stack: String(error?.stack || "").slice(0, 3000),
        url: window.location.href.slice(0, 500),
        ua: navigator.userAgent.slice(0, 300),
      });
      void fetch("/peliculas/api/client-error", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => {});
    } catch {}
  }, [error, isChunk]);

  return (
    <main className="page-wrap page-main">
      <div className="empty-state">
        <strong>Algo ha fallado al cargar esta pantalla.</strong>
        <p style={{ margin: "8px 0 0" }}>
          {isChunk
            ? "Se ha publicado una versión nueva. Recarga la página para continuar."
            : "Puedes reintentar o volver al inicio."}
        </p>
        <div style={{ marginTop: 16, display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
          <button type="button" className="btn btn-small btn-primary" onClick={() => window.location.reload()}>
            Recargar
          </button>
          <button type="button" className="btn btn-small" onClick={() => reset()}>
            Reintentar
          </button>
          <Link href="/" className="btn btn-small btn-ghost">
            Volver al inicio
          </Link>
        </div>
      </div>
    </main>
  );
}
