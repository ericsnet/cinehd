"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "./Icon";
import { useUiStore } from "@/lib/ui";
import { useLang } from "@/lib/client";
import { translate } from "@/lib/i18n";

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
  const setSearchOpen = useUiStore((state) => state.setSearchOpen);
  const [lang, setLang] = useLang();
  const [scrolled, setScrolled] = useState(false);
  const t = (key: string) => translate(lang, key);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      <header className="nav-bar fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-3" data-solid={scrolled ? "true" : "false"}>
        <div className="nav-capsule flex h-12 w-full max-w-[1200px] items-center gap-1 rounded-full px-3">
          <Link href="/" className="flex shrink-0 items-center px-2 text-[17px] font-extrabold tracking-[-0.04em] text-white" aria-label="ProxyHD inicio">
            pr<span className="text-[var(--accent,#f4f4f6)]">o</span>xyhd
          </Link>
          <nav className="hidden items-center gap-0.5 md:flex" aria-label="Navegación principal">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="nav-link"
                aria-current={isActive(item.href) ? "page" : undefined}
              >
                {t(item.key)}
              </Link>
            ))}
          </nav>
          <div className="flex-1" />
          <button
            type="button"
            className="hidden h-8 items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.06] px-3 text-[12px] text-white/50 transition-colors hover:bg-white/10 hover:text-white/75 sm:flex"
            onClick={() => setSearchOpen(true)}
            aria-label={t("search")}
          >
            <Icon name="search" size={14} />
            <span>{t("search")}…</span>
            <kbd className="rounded border border-white/10 bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-white/30">⌘K</kbd>
          </button>
          <select
            className="h-8 rounded-full border border-white/[0.08] bg-white/[0.06] px-2 text-[12px] text-white/70 outline-none"
            value={lang}
            onChange={(event) => setLang(event.target.value === "en" ? "en" : "es")}
            aria-label="Idioma / Language"
          >
            <option value="es">ES</option>
            <option value="en">EN</option>
          </select>
          <a
            href="/"
            className="hidden h-8 w-8 items-center justify-center rounded-full text-white/45 transition-colors hover:bg-white/10 hover:text-white md:flex"
            title={t("homeBack")}
            aria-label={t("homeBack")}
          >
            <Icon name="arrowLeft" size={16} />
          </a>
        </div>
      </header>
      <nav className="mobile-nav fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-white/[0.06] bg-black/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden" aria-label="Navegación móvil">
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
