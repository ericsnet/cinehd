"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { TitleSummary } from "@/lib/types";
import { catalogPath, genresForCatalog, type CatalogKind } from "@/lib/catalog";
import { apiUrl } from "@/lib/utils";
import { useLang } from "@/lib/client";
import { translate } from "@/lib/i18n";
import { TitleCard } from "./TitleCard";
import { Icon } from "./Icon";
import { Select } from "./Select";

interface CatalogResponse {
  items: TitleSummary[];
  page: number;
  totalPages: number;
}

export function CatalogClient({ kind }: { kind: CatalogKind }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [lang] = useLang();
  const t = (key: string) => translate(lang, key);
  const genres = genresForCatalog(kind);
  const genre = searchParams.get("genre") || "";
  const rawSort = searchParams.get("sort") || "popularity";
  const sort = rawSort === "rating" || rawSort === "year" ? rawSort : "popularity";
  const page = Math.max(1, Number(searchParams.get("page") || 1) || 1);
  const appliedQuery = searchParams.get("q") || "";
  const [query, setQuery] = useState(appliedQuery);

  useEffect(() => {
    setQuery(appliedQuery);
  }, [appliedQuery]);

  const heading =
    kind === "movie" ? t("catalogMovies") : kind === "anime" ? t("catalogAnime") : t("catalogSeries");

  const updateParams = (patch: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(patch)) {
      if (value === null || value === "") next.delete(key);
      else next.set(key, value);
    }
    if (resetPage) next.delete("page");
    const qs = next.toString();
    router.push(`${catalogPath(kind)}${qs ? `?${qs}` : ""}`, { scroll: false });
  };

  const catalogQuery = useQuery<CatalogResponse>({
    queryKey: ["catalog", kind, genre, sort, appliedQuery, page],
    queryFn: async () => {
      const params = new URLSearchParams({
        type: kind === "movie" ? "movie" : "tv",
        sort,
        page: String(page),
      });
      if (kind === "anime") params.set("anime", "1");
      if (genre) params.set("genre", genre);
      if (appliedQuery.trim()) params.set("q", appliedQuery.trim());
      const response = await fetch(`${apiUrl("/api/titles")}?${params.toString()}`, { cache: "no-store" });
      if (!response.ok) throw new Error("catalog failed");
      return (await response.json()) as CatalogResponse;
    },
  });

  const items = catalogQuery.data?.items || [];
  const totalPages = catalogQuery.data?.totalPages || 1;
  const selectedGenre = genres.find((item) => String(item.id) === String(genre))?.name;

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    updateParams({ q: query.trim() || null });
  };

  const genreOptions = [
    { value: "", label: t("allGenres") },
    ...genres.map((item) => ({ value: String(item.id), label: item.name })),
  ];
  const sortOptions = [
    { value: "popularity", label: t("popular") },
    { value: "rating", label: t("rating") },
    { value: "year", label: t("newest") },
  ];

  return (
    <main className="page-wrap page-main">
      <p className="kicker">{t("grid")}</p>
      <h1 className="page-title">
        {heading}
        {selectedGenre ? ` · ${selectedGenre}` : ""}
      </h1>

      <form onSubmit={onSubmit} className="catalog-toolbar">
        <div className="catalog-search">
          <Icon name="search" size={16} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("searchCatalog")}
            aria-label={t("searchCatalog")}
          />
        </div>
        <Select
          value={genre}
          onChange={(next) => updateParams({ genre: next || null })}
          options={genreOptions}
          ariaLabel={t("genre")}
          className="catalog-select"
        />
        <Select
          value={sort}
          onChange={(next) => updateParams({ sort: next === "popularity" ? null : next })}
          options={sortOptions}
          ariaLabel={t("sort")}
          className="catalog-select"
        />
        <button type="submit" className="btn btn-small btn-primary">
          <Icon name="search" size={15} />
          {t("search")}
        </button>
      </form>

      {catalogQuery.isLoading ? (
        <div className="grid-cards pd-stagger-children">
          {Array.from({ length: 12 }).map((_, index) => (
            <div className="skeleton skeleton-poster" key={index} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="empty-state pd-empty">
          <strong>{t("searchEmpty")}</strong>
        </div>
      ) : (
        <>
          <div className="grid-cards pd-stagger-children">
            {items.map((item) => (
              <TitleCard key={`${item.type}-${item.id}`} item={item} />
            ))}
          </div>
          {totalPages > 1 ? (
            <nav className="catalog-pagination" aria-label={t("page")}>
              <button
                type="button"
                className="btn btn-small"
                disabled={page <= 1}
                onClick={() => updateParams({ page: page > 2 ? String(page - 1) : null }, false)}
              >
                <Icon name="chevronLeft" size={14} />
                {t("previousPage")}
              </button>
              <span className="mono">
                {t("page")} {page} / {totalPages}
              </span>
              <button
                type="button"
                className="btn btn-small"
                disabled={page >= totalPages}
                onClick={() => updateParams({ page: String(page + 1) }, false)}
              >
                {t("nextPage")}
                <Icon name="chevronRight" size={14} />
              </button>
            </nav>
          ) : null}
        </>
      )}
    </main>
  );
}
