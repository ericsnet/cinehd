"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const isChunk = /ChunkLoadError|Loading chunk|dynamically imported module|Importing a module script/i.test(
    `${error?.name || ""} ${error?.message || ""}`,
  );
  return (
    <html lang="es">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#08090b",
          color: "#f2f4f6",
          fontFamily: "system-ui, sans-serif",
          padding: 24,
        }}
      >
        <div style={{ maxWidth: 520, textAlign: "center" }}>
          <h1 style={{ fontSize: 22, margin: "0 0 10px" }}>ProxyHD ha tenido un problema</h1>
          <p style={{ color: "#8b9199", lineHeight: 1.5, margin: "0 0 18px" }}>
            {isChunk
              ? "Se ha publicado una versión nueva. Recarga la página para continuar."
              : "Recarga la página o vuelve a intentarlo."}
          </p>
          <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                height: 38,
                padding: "0 16px",
                borderRadius: 999,
                border: 0,
                background: "#c9f24d",
                color: "#08090b",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Recargar
            </button>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                height: 38,
                padding: "0 16px",
                borderRadius: 999,
                border: "1px solid rgba(255,255,255,0.14)",
                background: "#0f1114",
                color: "#f2f4f6",
                cursor: "pointer",
              }}
            >
              Reintentar
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
