"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import type { ProgressEntry } from "@/lib/client";
import {
  pushSearchHistory,
  useLang,
  useProgressMap,
  useWatchlist,
} from "@/lib/client";
import type { Title, TitleSummary } from "@/lib/types";
import { translate } from "@/lib/i18n";
import { apiUrl, formatRuntime, mediaUrl } from "@/lib/utils";
import { TitleCard } from "./TitleCard";
import { Icon } from "./Icon";

function useT() {
  const [lang] = useLang();
  return (key: string) => translate(lang, key);
}

async function fetchTitle(slug: string): Promise<Title | null> {
  const response = await fetch(apiUrl(`/api/titles/${encodeURIComponent(slug)}`));
  if (!response.ok) return null;
  return (await response.json()) as Title;
}

export function SearchPageClient() {
  const router = useRouter();
  const params = useSearchParams();
  const initial = params.get("q") || "";
  const [query, setQuery] = useState(initial);
  const [submitted, setSubmitted] = useState(initial.trim());
  const t = useT();

  useEffect(() => {
    setQuery(initial);
    setSubmitted(initial.trim());
  }, [initial]);

  const searchQuery = useQuery<{ results: TitleSummary[] }>({
    queryKey: ["search-page", submitted],
    queryFn: async () => {
      if (submitted.length < 2) return { results: [] };
      const response = await fetch(
        `${apiUrl("/api/search")}?q=${encodeURIComponent(submitted)}`,
      );
      if (!response.ok) throw new Error("search failed");
      return (await response.json()) as { results: TitleSummary[] };
    },
    enabled: submitted.length >= 2,
  });

  const onSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const clean = query.trim();
    setSubmitted(clean);
    if (clean.length >= 2) pushSearchHistory(clean);
    router.push(`/buscar?q=${encodeURIComponent(clean)}`);
  };

  const results = searchQuery.data?.results || [];

  return (
    <main className="page-wrap page-main">
      <p className="kicker">{t("search")}</p>
      <h1 className="page-title">{t("search")}</h1>
      <form onSubmit={onSubmit} style={{ display: "flex", gap: 8, maxWidth: 640, marginBottom: 26 }}>
        <input
          className="search-input"
          style={{
            border: "1px solid var(--color-border)",
            background: "var(--color-surface)",
            borderRadius: "var(--radius-card)",
            padding: "0 14px",
            height: 44,
          }}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchPlaceholder")}
        />
        <button type="submit" className="btn btn-primary">
          <Icon name="search" size={16} />
          {t("search")}
        </button>
      </form>
      {submitted.length < 2 ? (
        <div className="empty-state pd-empty">{t("searchHint")}</div>
      ) : searchQuery.isLoading ? (
        <div className="grid-cards pd-stagger-children">
          {Array.from({ length: 8 }).map((_, index) => (
            <div className="skeleton skeleton-poster" key={index} />
          ))}
        </div>
      ) : results.length === 0 ? (
        <div className="empty-state pd-empty">
          <strong>
            {t("searchEmpty")} «{submitted}»
          </strong>
        </div>
      ) : (
        <>
          <p className="page-sub">
            {t("resultsFor")} «{submitted}» · {results.length}
          </p>
          <div className="grid-cards pd-stagger-children">
            {results.map((item) => (
              <TitleCard key={`${item.type}-${item.id}`} item={item} />
            ))}
          </div>
        </>
      )}
    </main>
  );
}

export function WatchlistClient() {
  const t = useT();
  const watchlist = useWatchlist();
  const queries = useQueries({
    queries: watchlist.ids.map((slug) => ({
      queryKey: ["title", slug],
      queryFn: () => fetchTitle(slug),
    })),
  });
  const titles = queries
    .map((query) => query.data)
    .filter((item): item is Title => Boolean(item));
  return (
    <main className="page-wrap page-main">
      <p className="kicker">{t("myList")}</p>
      <h1 className="page-title">{t("watchlistTitle")}</h1>
      {watchlist.ids.length === 0 ? (
        <div className="empty-state pd-empty">
          <strong>{t("watchlistEmpty")}</strong>
          {t("watchlistEmptyHint")}
        </div>
      ) : titles.length === 0 && queries.some((q) => q.isLoading) ? (
        <div className="grid-cards pd-stagger-children">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="skeleton skeleton-poster" />
          ))}
        </div>
      ) : (
        <div className="grid-cards pd-stagger-children">
          {titles.map((title) => (
            <TitleCard
              key={title.slug}
              item={{
                id: title.id,
                tmdbId: title.tmdbId,
                slug: title.slug,
                type: title.type,
                title: title.title,
                year: title.year,
                rating: title.rating,
                overview: title.overview,
                posterPath: title.posterPath,
                backdropPath: title.backdropPath,
                genres: title.genres,
                runtime: title.runtime,
                certification: title.certification,
                demo: title.demo,
              }}
            />
          ))}
        </div>
      )}
    </main>
  );
}

export function ContinueClient() {
  const t = useT();
  const progressMap = useProgressMap();
  const entries = useMemo(
    () =>
      (Object.values(progressMap) as ProgressEntry[])
        .filter((entry) => {
          if (!entry.duration || entry.duration <= 0) return true;
          return entry.time < entry.duration - 30 && entry.time / entry.duration < 0.93;
        })
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [progressMap],
  );
  const queries = useQueries({
    queries: entries.map((entry) => ({
      queryKey: ["title", entry.titleSlug],
      queryFn: () => fetchTitle(entry.titleSlug),
    })),
  });
  return (
    <main className="page-wrap page-main">
      <p className="kicker">{t("continue")}</p>
      <h1 className="page-title">{t("continueTitle")}</h1>
      {entries.length === 0 ? (
        <div className="empty-state pd-empty">
          <strong>{t("continueEmpty")}</strong>
          {t("continueEmptyHint")}
        </div>
      ) : (
        <div className="list-table pd-stagger-children">
          {entries.map((entry, index) => {
            const title = queries[index]?.data;
            const pct =
              entry.duration > 0 ? Math.min(100, Math.round((entry.time / entry.duration) * 100)) : 0;
            const detail =
              entry.type === "tv" ? `/serie/${entry.titleSlug}` : `/pelicula/${entry.titleSlug}`;
            return (
              <article className="list-row" key={entry.titleSlug}>
                <Link href={detail} className="list-row-thumb">
                  <img
                    src={mediaUrl(
                      title?.posterPath,
                      "poster",
                      240,
                      "webp",
                      `${entry.type}-${title?.id || entry.titleSlug}`,
                    )}
                    alt=""
                    width={62}
                    height={93}
                    loading="lazy"
                  />
                </Link>
                <div className="list-row-main">
                  <Link href={detail} style={{ fontWeight: 600 }}>
                    {entry.titleName}
                  </Link>
                  <p className="mono" style={{ marginTop: 4 }}>
                    {entry.type === "tv"
                      ? `T${entry.season || 1} E${entry.episode || 1}`
                      : t("movies")}{" "}
                    · {Math.round(entry.time / 60)} min vistos
                  </p>
                  <div className="progress-line">
                    <i style={{ transform: `scaleX(${pct / 100})` }} />
                  </div>
                </div>
                <Link href={detail} className="btn btn-small btn-primary">
                  <Icon name="play" size={14} />
                  {t("resume")}
                </Link>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}

interface StoredItem {
  id?: string;
  slug: string;
  title: string;
  year: number;
  size: number;
  subtitles: string | null;
  canAccess: boolean;
  season?: number;
  episode?: number;
}

export function DownloadsClient() {
  const t = useT();
  const storedQuery = useQuery<StoredItem[]>({
    queryKey: ["stored-movies"],
    queryFn: async () => {
      const response = await fetch(apiUrl("/api/movies/stored"), {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok) return [];
      const json = (await response.json()) as { items?: StoredItem[] };
      return Array.isArray(json.items) ? json.items : [];
    },
  });
  const items = storedQuery.data || [];
  return (
    <main className="page-wrap page-main">
      <p className="kicker">Servidor</p>
      <h1 className="page-title">{t("downloadsTitle")}</h1>
      <div className="hint-box" style={{ maxWidth: 760 }}>
        {t("downloadsHint")}
      </div>
      <div style={{ marginTop: 20, maxWidth: 900 }}>
        {storedQuery.isLoading ? (
          <p className="mono">{t("loading")}</p>
        ) : items.length === 0 ? (
          <div className="empty-state pd-empty">
            <strong>{t("downloadsEmpty")}</strong>
            {t("downloadsDisabled")}
          </div>
        ) : (
          <div className="list-table pd-stagger-children">
            {items.map((item) => (
              <article className="list-row" key={item.id || item.slug}>
                <div className="list-row-main">
                  <strong>
                    {item.title}
                    {item.season && item.episode ? ` · T${item.season} E${item.episode}` : ""}
                  </strong>
                  <p className="mono" style={{ marginTop: 4 }}>
                    {item.year} · {(item.size / (1024 * 1024)).toFixed(1)} MB ·{" "}
                    {item.subtitles ? "Subtítulos VTT" : "Sin subtítulos"}
                  </p>
                </div>
                {item.canAccess ? (
                  <a
                    className="btn btn-small btn-primary"
                    href={apiUrl(`/api/movies/stored/${encodeURIComponent(item.id || item.slug)}/file`)}
                  >
                    <Icon name="play" size={14} />
                    {t("play")}
                  </a>
                ) : (
                  <a className="btn btn-small" href="/shop/peliculas">
                    <Icon name="info" size={14} />
                    {t("downloadsQueued")}
                  </a>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

interface PersonPayload {
  id: number;
  name: string;
  profilePath: string | null;
  knownFor: TitleSummary[];
}

export function PersonaClient({ id }: { id: string }) {
  const t = useT();
  const query = useQuery<PersonPayload>({
    queryKey: ["person", id],
    queryFn: async () => {
      const response = await fetch(apiUrl(`/api/person/${encodeURIComponent(id)}`));
      if (!response.ok) throw new Error("notfound");
      return (await response.json()) as PersonPayload;
    },
  });
  const person = query.data;
  return (
    <main className="page-wrap page-main">
      <p className="kicker">{t("personTitle")}</p>
      {query.isLoading ? (
        <div className="skeleton skeleton-line" style={{ width: 260, height: 42 }} />
      ) : !person ? (
        <div className="empty-state pd-empty">{t("personEmpty")}</div>
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 18, marginBottom: 26 }}>
            <span className="cast-photo" style={{ width: 110, height: 110, margin: 0 }}>
              <img
                src={mediaUrl(person.profilePath, "profile", 240, "webp", person.name)}
                alt={`Foto de ${person.name}`}
                width={110}
                height={110}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            </span>
            <div>
              <h1 className="page-title" style={{ marginBottom: 4 }}>
                {person.name}
              </h1>
              <p className="mono">{person.knownFor.length} {t("personTitles")}</p>
            </div>
          </div>
          <div className="grid-cards pd-stagger-children">
            {person.knownFor.map((item) => (
              <TitleCard key={`${item.type}-${item.id}`} item={item} />
            ))}
          </div>
        </>
      )}
    </main>
  );
}

export function GenreClient({ id }: { id: string }) {
  const t = useT();
  const query = useQuery<{ items: TitleSummary[] }>({
    queryKey: ["genre", id],
    queryFn: async () => {
      const response = await fetch(
        `${apiUrl("/api/titles")}?genre=${encodeURIComponent(id)}&page=1`,
      );
      if (!response.ok) throw new Error("genre failed");
      return (await response.json()) as { items: TitleSummary[] };
    },
  });
  const items = query.data?.items || [];
  const name =
    items[0]?.genres.find((genre) => String(genre.id) === String(id))?.name ||
    `${t("genre")} ${id}`;
  return (
    <main className="page-wrap page-main">
      <p className="kicker">{t("genrePage")}</p>
      <h1 className="page-title">{name}</h1>
      {query.isLoading ? (
        <div className="grid-cards pd-stagger-children">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="skeleton skeleton-poster" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="empty-state pd-empty">{t("searchEmpty")}</div>
      ) : (
        <div className="grid-cards pd-stagger-children">
          {items.map((item) => (
            <TitleCard key={`${item.type}-${item.id}`} item={item} />
          ))}
        </div>
      )}
    </main>
  );
}
