"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiUrl, formatRating, mediaUrl } from "@/lib/utils";
import { pushSearchHistory, readSearchHistory, useLang } from "@/lib/client";
import { translate } from "@/lib/i18n";
import { Icon } from "./Icon";
import { useUiStore } from "@/lib/ui";
import type { TitleSummary } from "@/lib/types";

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
      router.push(detailHref(item));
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

  if (!open) return null;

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

  let counter = 0;
  const moviesStart = counter;
  counter += results.movies.length;
  const seriesStart = counter;

  return (
    <div
      className="search-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={t("search")}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setOpen(false);
      }}
    >
      <div className="search-box">
        <div className="search-input-row">
          <Icon name="search" size={18} />
          <input
            ref={inputRef}
            className="search-input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchPlaceholder")}
            autoComplete="off"
          />
          <button
            type="button"
            className="header-icon"
            onClick={() => setOpen(false)}
            aria-label="Cerrar búsqueda"
          >
            <Icon name="close" size={15} />
          </button>
        </div>
        <div className="search-results">
          {enabled && searchQuery.isFetching && results.flat.length === 0 ? (
            <p className="mono" style={{ padding: "18px 12px" }}>{t("loading")}</p>
          ) : enabled && results.flat.length === 0 ? (
            <p className="mono" style={{ padding: "18px 12px" }}>
              {t("searchEmpty")} «{debounced}»
            </p>
          ) : enabled ? (
            <>
              {results.movies.length > 0 && (
                <p className="search-group-label">{t("movies")}</p>
              )}
              {results.movies.map((item, i) => renderResult(item, moviesStart + i))}
              {results.series.length > 0 && (
                <p className="search-group-label">{t("series")}</p>
              )}
              {results.series.map((item, i) => renderResult(item, seriesStart + i))}
            </>
          ) : (
            <>
              {history.length > 0 && (
                <>
                  <p className="search-group-label">{t("searchHistory")}</p>
                  <div className="search-history">
                    {history.map((item) => (
                      <button key={item} type="button" onClick={() => setQuery(item)}>
                        {item}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <p className="search-group-label">{t("searchTrending")}</p>
              {(trendingQuery.data?.results || []).map((item, i) => renderResult(item, i))}
              {query.trim().length === 1 && (
                <p className="mono" style={{ padding: "12px 14px" }}>{t("searchHint")}</p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
