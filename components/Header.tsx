"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Icon, type IconName } from "./Icon";
import { useUiStore } from "@/lib/ui";
import { useLang } from "@/lib/client";
import { translate } from "@/lib/i18n";
import { transitionNavigate } from "./TransitionLink";
import { ANIME_GENRES, MOVIE_GENRES, TV_GENRES, isAnimeTitle } from "@/lib/catalog";
import { apiUrl } from "@/lib/utils";
import type { Genre, Title } from "@/lib/types";

type NavItem = {
  href: string;
  key: string;
  icon: IconName;
  genres?: Genre[];
};

const NAV: NavItem[] = [
  { href: "/", key: "home", icon: "home" },
  { href: "/peliculas", key: "movies", icon: "film", genres: MOVIE_GENRES },
  { href: "/series", key: "series", icon: "tv", genres: TV_GENRES },
  { href: "/anime", key: "anime", icon: "sparkles", genres: ANIME_GENRES },
  { href: "/directo", key: "liveTv", icon: "live" },
  { href: "/mi-lista", key: "myList", icon: "list" },
];

function cleanPath(pathname: string): string {
  // Next's usePathname already removes the /peliculas basePath. Do not strip it
  // again or the movie catalog route (/peliculas) would look like the home route.
  return pathname || "/";
}

export function Header() {
  const pathname = cleanPath(usePathname() || "/");
  const router = useRouter();
  const setSearchOpen = useUiStore((state) => state.setSearchOpen);
  const [lang, setLang] = useLang();
  const [scrolled, setScrolled] = useState(false);
  const [indicator, setIndicator] = useState({ left: 0, width: 73 });
  const [hoveredHref, setHoveredHref] = useState<string | null>(null);
  const [openMenuHref, setOpenMenuHref] = useState<string | null>(null);
  const [mobileOpenHref, setMobileOpenHref] = useState<string | null>(null);
  const navRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const t = (key: string) => translate(lang, key);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setOpenMenuHref(null);
    setHoveredHref(null);
    setMobileOpenHref(null);
  }, [pathname]);

  const detailMatch = pathname.match(/^\/(pelicula|serie)\/([^/]+)\/?$/);
  const detailSlug = detailMatch ? decodeURIComponent(detailMatch[2]) : "";
  const detailQuery = useQuery<Title>({
    queryKey: ["title", detailSlug],
    queryFn: async () => {
      const response = await fetch(apiUrl(`/api/titles/${encodeURIComponent(detailSlug)}`), {
        cache: "no-store",
      });
      if (!response.ok) throw new Error("title failed");
      return (await response.json()) as Title;
    },
    enabled: Boolean(detailSlug),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const detailData = detailQuery.data;
  const detailCategory = detailMatch
    ? detailData
      ? isAnimeTitle(detailData)
        ? "/anime"
        : detailData.type === "movie"
          ? "/peliculas"
          : "/series"
      : detailMatch[1] === "pelicula"
        ? "/peliculas"
        : "/series"
    : null;

  const isActive = (href: string) => {
    if (detailCategory) return href === detailCategory;
    return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  };
  const activeHref = detailCategory || (NAV.find((item) => isActive(item.href)) || NAV[0]).href;

  const placeIndicator = (href: string) => {
    const el = navRefs.current[href];
    if (!el) return;
    const item = (el.closest(".b-nav-item") as HTMLElement | null) || el;
    setIndicator({ left: item.offsetLeft, width: item.offsetWidth });
  };

  useEffect(() => {
    const id = window.requestAnimationFrame(() => placeIndicator(activeHref));
    return () => window.cancelAnimationFrame(id);
  }, [activeHref, pathname, lang]);

  const mobileItem = NAV.find((item) => item.href === mobileOpenHref && item.genres?.length);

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
              setOpenMenuHref(null);
              placeIndicator(activeHref);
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
                  className="b-nav-item"
                  data-active={hoveredHref === item.href || (!hoveredHref && activeHref === item.href) ? "true" : "false"}
                  onMouseEnter={(event) => {
                    setHoveredHref(item.href);
                    setOpenMenuHref(item.genres?.length ? item.href : null);
                    setIndicator({
                      left: event.currentTarget.offsetLeft,
                      width: event.currentTarget.offsetWidth,
                    });
                  }}
                >
                  <button
                    ref={(el) => {
                      navRefs.current[item.href] = el;
                    }}
                    type="button"
                    aria-current={isActive(item.href) ? "page" : undefined}
                    aria-haspopup={item.genres?.length ? "menu" : undefined}
                    aria-expanded={item.genres?.length ? openMenuHref === item.href : undefined}
                    onFocus={(event) => {
                      setHoveredHref(item.href);
                      if (item.genres?.length) setOpenMenuHref(item.href);
                      const itemEl = event.currentTarget.closest(".b-nav-item") as HTMLElement | null;
                      setIndicator({
                        left: itemEl?.offsetLeft ?? event.currentTarget.offsetLeft,
                        width: itemEl?.offsetWidth ?? event.currentTarget.offsetWidth,
                      });
                    }}
                    onClick={() => {
                      setOpenMenuHref(null);
                      setHoveredHref(null);
                      transitionNavigate(router, item.href);
                    }}
                  >
                    {t(item.key)}
                  </button>
                  {item.genres?.length && openMenuHref === item.href ? (
                    <div className="b-submenu-hold">
                      <div className="b-submenu" role="menu" aria-label={`${t(item.key)} · ${t("genres")}`}>
                        <Link
                          href={item.href}
                          className="b-submenu-all"
                          role="menuitem"
                          onClick={() => setOpenMenuHref(null)}
                        >
                          <Icon name="list" size={14} />
                          {t("viewAll")} · {t(item.key)}
                        </Link>
                        <div className="b-submenu-grid">
                          {item.genres.map((genre) => (
                            <Link
                              key={genre.id}
                              href={`${item.href}?genre=${genre.id}`}
                              role="menuitem"
                              onClick={() => setOpenMenuHref(null)}
                            >
                              {genre.name}
                            </Link>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : null}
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
            <a
              href="/"
              className="b-proxy-back"
              aria-label="Volver a Proxy Web"
              title="Volver a Proxy Web"
            >
              <Icon name="arrowLeft" size={16} />
              <span className="b-proxy-back-words">Proxy Web</span>
            </a>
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

      {mobileItem ? (
        <div className="pd-mobile-submenu" role="menu" aria-label={`${t(mobileItem.key)} · ${t("genres")}`}>
          <div className="pd-mobile-submenu-head">
            <strong>{t(mobileItem.key)}</strong>
            <button type="button" aria-label="Cerrar" onClick={() => setMobileOpenHref(null)}>
              <Icon name="close" size={16} />
            </button>
          </div>
          <Link href={mobileItem.href} className="pd-mobile-submenu-all" onClick={() => setMobileOpenHref(null)}>
            {t("viewAll")} · {t(mobileItem.key)}
          </Link>
          <div className="pd-mobile-submenu-grid">
            {mobileItem.genres?.map((genre) => (
              <Link
                key={genre.id}
                href={`${mobileItem.href}?genre=${genre.id}`}
                onClick={() => setMobileOpenHref(null)}
              >
                {genre.name}
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      <nav className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-white/[0.06] bg-black/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden" aria-label="Navegación móvil">
        {NAV.map((item) => {
          const active = isActive(item.href);
          if (item.genres?.length) {
            const expanded = mobileOpenHref === item.href;
            return (
              <button
                key={item.href}
                type="button"
                className={`flex flex-1 flex-col items-center gap-1 py-2 text-[10px] ${active || expanded ? "text-white" : "text-white/40"}`}
                aria-expanded={expanded}
                aria-haspopup="menu"
                onClick={() => setMobileOpenHref((current) => (current === item.href ? null : item.href))}
              >
                <Icon name={item.icon} size={18} />
                <span>{t(item.key)}</span>
              </button>
            );
          }
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-1 flex-col items-center gap-1 py-2 text-[10px] ${active ? "text-white" : "text-white/40"}`}
            >
              <Icon name={item.icon} size={18} />
              <span>{t(item.key)}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
