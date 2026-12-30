"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { useUiStore } from "@/lib/ui";
import { useLang } from "@/lib/client";
import { translate } from "@/lib/i18n";
import { transitionNavigate } from "./TransitionLink";

const NAV = [
  { href: "/", key: "home" },
  { href: "/mi-lista", key: "myList" },
  { href: "/continuar", key: "continue" },
  { href: "/descargas", key: "downloads" },
] as const;

function cleanPath(pathname: string): string {
  return pathname.replace(/^\/peliculas/, "") || "/";
}

export function Header() {
  const pathname = cleanPath(usePathname() || "/");
  const router = useRouter();
  const setSearchOpen = useUiStore((state) => state.setSearchOpen);
  const [lang, setLang] = useLang();
  const [scrolled, setScrolled] = useState(false);
  const [indicator, setIndicator] = useState({ left: 0, width: 73 });
  const [hoveredHref, setHoveredHref] = useState<string | null>(null);
  const navRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const t = (key: string) => translate(lang, key);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  const activeHref = (NAV.find((item) => isActive(item.href)) || NAV[0]).href;

  const placeIndicator = (href: string) => {
    const el = navRefs.current[href];
    if (!el) return;
    setIndicator({ left: el.offsetLeft, width: el.offsetWidth });
  };

  useEffect(() => {
    const active = NAV.find((item) => isActive(item.href)) || NAV[0];
    const id = window.requestAnimationFrame(() => placeIndicator(active.href));
    return () => window.cancelAnimationFrame(id);
  }, [pathname, lang]);

  return (
    <>
      <header className="b-nav" data-solid={scrolled ? "true" : "false"} data-tight={scrolled ? "true" : undefined}>
        <div className="b-nav-in">
          <Link href="/" className="b-wordmark" aria-label="ProxyHD home">
            <span className="inline-flex items-center" aria-label="proxyhd.">
              <span aria-hidden="true" className="font-display text-[21px] font-semibold leading-none text-white" style={{ letterSpacing: "-0.045em" }}>
                proxy<span style={{ color: "var(--brand)" }}>hd</span>.
              </span>
            </span>
          </Link>
          <nav
            aria-label="Main"
            className="hidden lg:block"
            onMouseLeave={() => {
              setHoveredHref(null);
              const active = NAV.find((item) => isActive(item.href)) || NAV[0];
              placeIndicator(active.href);
            }}
          >
            <div className="b-links">
              <span
                aria-hidden="true"
                className="seg-indicator seg-pill"
                style={{
                  transform: `translate(${indicator.left}px, 0px)`,
                  width: indicator.width,
                  height: 40,
                }}
              />
              {NAV.map((item) => (
                <div
                  key={item.href}
                  data-active={hoveredHref === item.href || (!hoveredHref && activeHref === item.href) ? "true" : "false"}
                >
                  <button
                    ref={(el) => {
                      navRefs.current[item.href] = el;
                    }}
                    type="button"
                    aria-current={isActive(item.href) ? "page" : undefined}
                    onMouseEnter={(event) => {
                      setHoveredHref(item.href);
                      setIndicator({
                        left: event.currentTarget.offsetLeft,
                        width: event.currentTarget.offsetWidth,
                      });
                    }}
                    onFocus={(event) => {
                      setHoveredHref(item.href);
                      setIndicator({
                        left: event.currentTarget.offsetLeft,
                        width: event.currentTarget.offsetWidth,
                      });
                    }}
                    onClick={() => transitionNavigate(router, item.href)}
                  >
                    {t(item.key)}
                  </button>
                </div>
              ))}
            </div>
          </nav>
          <div className="b-tools">
            <button
              type="button"
              className="b-seek"
              aria-label={t("search")}
              title={t("search")}
              onClick={() => setSearchOpen(true)}
            >
              <Icon name="search" size={18} />
              <span className="b-seek-words" aria-hidden="true">
                {t("search")}
                <kbd>/</kbd>
              </span>
            </button>
            <button type="button" aria-label="Idioma / Language" title="Idioma / Language" onClick={() => setLang(lang === "es" ? "en" : "es")}>
              <span className="text-[12px] font-semibold">{lang.toUpperCase()}</span>
            </button>
            <button
              type="button"
              className="b-face"
              aria-label="Inicio"
              title="Inicio"
              onClick={() => transitionNavigate(router, "/")}
            >
              <Icon name="home" size={17} />
            </button>
          </div>
        </div>
      </header>
      <nav className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-white/[0.06] bg-black/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden" aria-label="Navegación móvil">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`flex flex-1 flex-col items-center gap-1 py-2 text-[10px] ${isActive(item.href) ? "text-white" : "text-white/40"}`}
          >
            <Icon
              name={
                item.href === "/"
                  ? "home"
                  : item.href === "/mi-lista"
                    ? "list"
                    : item.href === "/continuar"
                      ? "clock"
                      : "download"
              }
              size={18}
            />
            <span>{t(item.key)}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}
