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
      <header className={`site-header${scrolled ? " is-scrolled" : ""}`}>
        <Link href="/" className="wordmark" aria-label="ProxyHD inicio">
          pr<span className="w-accent">o</span>xyhd
        </Link>
        <nav className="site-nav" aria-label="Navegación principal">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={isActive(item.href) ? "active" : ""}
            >
              {t(item.key)}
            </Link>
          ))}
        </nav>
        <div className="site-header-spacer" />
        <button
          type="button"
          className="search-trigger"
          onClick={() => setSearchOpen(true)}
          aria-label={t("search")}
        >
          <Icon name="search" size={15} />
          <span>{t("search")}…</span>
          <kbd>⌘K</kbd>
        </button>
        <select
          className="lang-select"
          value={lang}
          onChange={(event) => setLang(event.target.value === "en" ? "en" : "es")}
          aria-label="Idioma / Language"
        >
          <option value="es">ES</option>
          <option value="en">EN</option>
        </select>
        <a href="/" className="header-icon desktop-only" title={t("homeBack")} aria-label={t("homeBack")}>
          <Icon name="arrowLeft" size={16} />
        </a>
      </header>
      <nav className="mobile-nav" aria-label="Navegación móvil">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={isActive(item.href) ? "active" : ""}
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
