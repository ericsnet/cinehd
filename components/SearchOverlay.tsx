"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiUrl, formatRating, mediaUrl } from "@/lib/utils";
import { pushSearchHistory, readSearchHistory, useLang } from "@/lib/client";
import { translate } from "@/lib/i18n";
import { Icon } from "./Icon";
import { useUiStore } from "@/lib/ui";
import type { TitleSummary } from "@/lib/types";
import { transitionNavigate } from "./TransitionLink";
import { usePresence } from "./usePresence";

interface SearchResponse {
  q: string;
  results: TitleSummary[];
}

function detailHref(item: TitleSummary): string {
  return item.type === "movie" ? `/pelicula/${item.slug}` : `/serie/${item.slug}`;
}

export function SearchOverlay() {
  const open = useUiStore((state) => state.searchOpen);
  const setOpen = useUiStore((state) => state.setSearchOpen);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLElement>(null);
  const { mounted, exiting } = usePresence(open, 190);
  const router = useRouter();
  const [lang] = useLang();
  const t = (key: string) => translate(lang, key);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      } else if (event.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [setOpen]);

  useEffect(() => {
    if (!open) return;
    setHistory(readSearchHistory());
    setActive(-1);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
    document.body.style.overflow = "hidden";
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = "";
    };
  }, [open]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const enabled = open && debounced.length >= 2;
  const searchQuery = useQuery<SearchResponse>({
    queryKey: ["search", debounced],
    queryFn: async () => {
      const response = await fetch(`${apiUrl("/api/search")}?q=${encodeURIComponent(debounced)}`);
      if (!response.ok) throw new Error("search failed");
      return (await response.json()) as SearchResponse;
    },
    enabled,
  });

  const trendingQuery = useQuery<{ results: TitleSummary[] }>({
    queryKey: ["search-trending"],
    queryFn: async () => {
      const response = await fetch(`${apiUrl("/api/titles")}?sort=popularity&page=1`);
      if (!response.ok) return { results: [] };
      const data = (await response.json()) as { items?: TitleSummary[] };
      return { results: (data.items || []).slice(0, 6) };
    },
    enabled: open,
  });

  const results = useMemo(() => {
    const list = enabled ? searchQuery.data?.results || [] : [];
    return {
      movies: list.filter((item) => item.type === "movie"),
      series: list.filter((item) => item.type === "tv"),
      flat: [...list.filter((i) => i.type === "movie"), ...list.filter((i) => i.type === "tv")],
    };
  }, [enabled, searchQuery.data]);

  const go = useCallback(
    (item: TitleSummary) => {
      if (debounced.length >= 2) {
        pushSearchHistory(debounced);
        setHistory(readSearchHistory());
      }
      setOpen(false);
      const preview = previewRef.current;
      const name = `pd-poster-${item.slug}`;
      if (preview) preview.style.viewTransitionName = name;
      const transition = transitionNavigate(router, detailHref(item));
      if (transition) {
        const clear = () => {
          if (preview) preview.style.viewTransitionName = "";
        };
        void transition.finished.then(clear, clear);
      } else if (preview) {
        preview.style.viewTransitionName = "";
      }
    },
    [debounced, router, setOpen],
  );

  const openSearchPage = useCallback(() => {
    const q = query.trim();
    if (q.length < 2) return;
    pushSearchHistory(q);
    setHistory(readSearchHistory());
    setOpen(false);
    router.push(`/buscar?q=${encodeURIComponent(q)}`);
  }, [query, router, setOpen]);

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!results.flat.length) return;
      setActive((prev) => (prev + 1) % results.flat.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!results.flat.length) return;
      setActive((prev) => (prev <= 0 ? results.flat.length - 1 : prev - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (active >= 0 && results.flat[active]) go(results.flat[active]);
      else openSearchPage();
    }
  };

  if (!mounted) return null;

  const renderResult = (item: TitleSummary, index: number) => (
    <button
      key={`${item.type}-${item.id}`}
      type="button"
      className={`search-result${index === active ? " active" : ""}`}
      onMouseEnter={() => setActive(index)}
      onClick={() => go(item)}
      style={{ width: "100%", textAlign: "left", background: "none", cursor: "pointer" }}
    >
      <span className="search-thumb">
        <Image
          src={mediaUrl(item.posterPath, "poster", 240, "webp", `${item.type}-${item.id}`)}
          alt=""
          width={38}
          height={54}
          unoptimized
        />
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="search-result-name" style={{ display: "block" }}>
          {item.title}
        </span>
        <span className="search-result-meta">
          {item.type === "movie" ? t("movies") : t("series")} · {item.year} · ★ {formatRating(item.rating)}
        </span>
      </span>
      <Icon name="chevronRight" size={15} />
    </button>
  );

  const flat = results.flat.length ? results.flat : trendingQuery.data?.results || [];
  const selected = flat[active >= 0 ? active : 0] || flat[0] || null;

  return (
    <div className={`pd-search-overlay fixed inset-0 z-[200] overflow-y-auto bg-black text-white${exiting || !open ? " pd-exit" : ""}`} role="dialog" aria-modal="true" aria-label={t("search")}>
      <div className="mx-auto flex min-h-full w-full max-w-none flex-col px-4 py-5 sm:px-8 sm:py-8">
        <div className="flex items-start gap-4 border-b border-white/20 pb-5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Icon name="search" size={28} className="shrink-0 text-white/50" />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder={t("searchPlaceholder")}
              aria-label={t("searchPlaceholder")}
              autoComplete="off"
              className="min-w-0 flex-1 bg-transparent text-[clamp(38px,7vw,92px)] font-semibold leading-none tracking-[-0.04em] text-white outline-none placeholder:text-white/20"
            />
            <span className="h-[0.9em] w-[2px] animate-pulse bg-[var(--brand)]" aria-hidden="true" />
          </div>
          <button type="button" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-white/70 transition-colors hover:bg-white/15 hover:text-white" onClick={() => setOpen(false)} aria-label="Cerrar búsqueda">
            <Icon name="close" size={20} />
          </button>
        </div>

        <div className="mt-7 grid flex-1 gap-8 lg:grid-cols-2">
          <aside className="min-w-0">
            <h2 className="mb-4 text-[13px] font-medium text-white/45">Best matches</h2>
            <div className="space-y-1">
              {enabled && searchQuery.isFetching && results.flat.length === 0 ? (
                <p className="text-[13px] text-white/35">{t("loading")}</p>
              ) : enabled && results.flat.length === 0 ? (
                <p className="text-[13px] text-white/35">{t("searchEmpty")} «{debounced}»</p>
              ) : (
                flat.map((item, index) => (
                  <button
                    key={`${item.type}-${item.id}`}
                    type="button"
                    className={`pd-search-result flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors ${selected && selected.id === item.id && selected.type === item.type ? "bg-white/[0.09]" : "hover:bg-white/[0.05]"}`}
                    style={{ "--i": Math.min(index, 8) } as CSSProperties}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => go(item)}
                  >
                    <span className="h-[58px] w-[42px] shrink-0 overflow-hidden rounded-md bg-white/[0.06]">
                      <img src={mediaUrl(item.posterPath, "poster", 240, "webp", `${item.type}-${item.id}`)} alt="" width={42} height={58} className="h-full w-full object-cover" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium text-white/90">{item.title}</span>
                      <span className="mt-0.5 block truncate text-[11px] text-white/40">
                        {item.type === "movie" ? "Movie" : "TV show"} · {item.year} · ★ {formatRating(item.rating)}
                      </span>
                    </span>
                  </button>
                ))
              )}
              {history.length > 0 && !enabled ? (
                <div className="mt-6 flex flex-wrap gap-2">
                  {history.slice(0, 6).map((item) => (
                    <button key={item} type="button" className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[12px] text-white/55 hover:text-white" onClick={() => setQuery(item)}>
                      {item}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          </aside>

          <section ref={previewRef} className="relative aspect-video min-h-[280px] overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.03]">
            {selected ? (
              <>
                <img key={`${selected.type}-${selected.id}`} src={mediaUrl(selected.backdropPath || selected.posterPath, "backdrop", 1200, "webp", `${selected.type}-${selected.id}`)} alt="" className="pd-preview-img h-full w-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/10 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
                  {selected.logoPath ? (
                    <img src={mediaUrl(selected.logoPath, "logo", 500, "webp", `${selected.type}-${selected.id}-logo`)} alt={selected.title} className="max-h-[72px] w-auto max-w-[70%] object-contain object-left drop-shadow-lg" />
                  ) : (
                    <h3 className="text-[clamp(24px,4vw,52px)] font-bold leading-none tracking-[-0.04em] text-white drop-shadow-lg">{selected.title}</h3>
                  )}
                  <p className="mt-2 text-[13px] text-white/60">{selected.type === "movie" ? "Movie" : "TV show"} · {selected.year} · ★ {formatRating(selected.rating)}</p>
                </div>
              </>
            ) : (
              <div className="grid h-full min-h-[280px] place-items-center text-[13px] text-white/30">Escribe para buscar</div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
