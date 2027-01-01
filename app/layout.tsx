import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { Header } from "@/components/Header";
import { SearchOverlay } from "@/components/SearchOverlay";

const inter = localFont({
  src: "../public/fonts/InterVariable.woff2",
  variable: "--font-inter",
  display: "swap",
  weight: "100 900",
});

const interTight = localFont({
  src: "../public/fonts/InterTightVariable.woff2",
  variable: "--font-inter-tight",
  display: "swap",
  weight: "100 900",
});

const jetbrains = localFont({
  src: "../public/fonts/JetBrainsMono.woff2",
  variable: "--font-jetbrains",
  display: "swap",
  weight: "100 800",
});

export const metadata: Metadata = {
  title: "Inici - Classroom",
  description: "Tu cine en streaming, sin ruido.",
  icons: { icon: [{ url: "/peliculas/favicon.png?v=20261130b", type: "image/png" }] },
};

export const viewport: Viewport = {
  themeColor: "#08090b",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="es"
      className={`${inter.variable} ${interTight.variable} ${jetbrains.variable} beta`}
      data-ui="beta"
      data-corners="round"
      data-lite=""
      style={{
        "--accent": "#f03000",
        "--bg": "#0a0a0a",
        "--surface": "#161618",
        "--mtv-accent": "#ef4444",
        "--mtv-accent-rgb": "239, 68, 68",
        "--mtv-accent-soft-rgb": "245, 139, 139",
        "--accent-fg": "#fff",
        "--mtv-accent-fg": "#fff",
      } as React.CSSProperties}
    >
      <head>
        <link rel="stylesheet" href="/peliculas/moana.css" />
        <link rel="stylesheet" href="/peliculas/beta-app.css" />
        <link rel="stylesheet" href="/peliculas/beta-look.css" />
        <link rel="stylesheet" href="/peliculas/moana-overrides.css" />
        <link rel="stylesheet" href="/island/styles.css" />
        <link rel="stylesheet" href="/css/island.css" />
        <link rel="stylesheet" href="/css/localify-page.css" />
        <link rel="stylesheet" href="/css/announcements.css" />
        <link rel="stylesheet" href="/peliculas/animations.css" />
        <link rel="stylesheet" href="/peliculas/catalog-ui.css" />
        <link rel="stylesheet" href="/peliculas/ui-refresh.css" />
        <link rel="stylesheet" href="/peliculas/live-tv.css" />
      </head>
      <body>
        <Providers>
          <Header />
          <SearchOverlay />
          {children}
          <form method="post" action="/api/panic" className="panic-button-form" data-zone="panic">
            <button className="panic-button" type="submit" title="Redirigir este dispositivo a Classroom durante 5 minutos" aria-label="Pánico">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3 2 21h20Z" />
                <path d="M12 9v5M12 18h.01" />
              </svg>
              <span>Pánico</span>
            </button>
          </form>
          <footer className="site-footer">
            <span>
              <span className="wordmark" style={{ fontSize: 16 }}>
                pr<span className="w-accent">o</span>xyhd
              </span>{" "}
              · streaming en pruebas para el creador
            </span>
            <span className="mono">Datos: TMDB · Interfaz local</span>
          </footer>
        </Providers>
        <script src="/busy.js" />
        <script type="module" src="/island/boot.js" />
        {/* now-playing.js no se carga en ProxyHD: evita que la isla anuncie
            "Reproduciendo vídeo" en películas, tráilers y Directo. El resto de
            notificaciones de la isla (ProxyIsland / announcements) siguen activas. */}
        <script src="/announcements.js" defer />
        <script src="/session-guard.js" defer />
      </body>
    </html>
  );
}
