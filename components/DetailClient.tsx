"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Episode, Title } from "@/lib/types";
import {
  apiUrl,
  formatRating,
  formatRuntime,
  imgSrcSet,
  mediaUrl,
} from "@/lib/utils";
import {
  ensureServerStateHydrated,
  removeProgress,
  saveProgress,
  saveSourcePref,
  useLang,
  useProgressMap,
  useWatchlist,
} from "@/lib/client";
import { translate } from "@/lib/i18n";
import type { TrailerSource } from "@/lib/trailersShared";
import { TrailerPlayer } from "./TrailerPlayer";
import { Icon } from "./Icon";
import { RatingStar } from "./RatingStar";
import { Select } from "./Select";
import { Modal } from "./Modal";
import { SourcePanel } from "./SourcePanel";
import { TransitionLink } from "./TransitionLink";
import { usePresence } from "./usePresence";

const POSTER_WIDTHS = [240, 400, 600, 800, 1200];
const BACKDROP_WIDTHS = [600, 800, 1200];
const PROFILE_WIDTHS = [120, 240];

interface DownloadItem {
  id: string;
  slug: string;
  title: string;
  status: string;
  progress: number;
  message: string;
  error: string;
  bytes: number;
  total: number;
  season?: number;
  episode?: number;
  episodeName?: string;
  url?: string;
  updatedAt: number;
}

function triggerBrowserDownload(url: string): void {
  const link = document.createElement("a");
  link.href = url;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function DetailClient({ type, slug }: { type: "movie" | "tv"; slug: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [lang] = useLang();
  const t = (key: string) => translate(lang, key);
  const watchlist = useWatchlist();
  const progressMap = useProgressMap();
  const [expanded, setExpanded] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [trailerFailedKey, setTrailerFailedKey] = useState("");
  const [toast, setToast] = useState("");
  const [season, setSeason] = useState(1);
  const seasonTouchedRef = useRef(false);
  const [progressReady, setProgressReady] = useState(false);
  const [selectedSource, setSelectedSource] = useState("");
  const [downloadPending, setDownloadPending] = useState("");
  const downloadStatusRef = useRef<Record<string, string>>({});
  const [tab, setTab] = useState<"episodes" | "more" | "cast">("episodes");
  const [episodeSearch, setEpisodeSearch] = useState("");
  const [episodeSort, setEpisodeSort] = useState<"oldest" | "newest">("oldest");
  const [episodeView, setEpisodeView] = useState<"numbers" | "list" | "cards">("cards");
  const trailerPresence = usePresence(trailerOpen, 160);
  const sourcesPresence = usePresence(sourcesOpen, 180);

  useEffect(() => {
    setTrailerFailedKey("");
  }, [trailerOpen, slug]);

  const titleQuery = useQuery<Title>({
    queryKey: ["title", slug],
    queryFn: async () => {
      const response = await fetch(apiUrl(`/api/titles/${encodeURIComponent(slug)}`), {
        cache: "no-store",
      });
      if (response.status === 404) throw new Error("notfound");
      if (!response.ok) throw new Error("temporary");
      return (await response.json()) as Title;
    },
    retry: (count, error) =>
      !(error instanceof Error && error.message === "notfound") && count < 2,
    retryDelay: (attempt) => Math.min(600 * (attempt + 1), 1800),
  });

  const title = titleQuery.data;

  const seasons = useMemo(() => title?.seasons || [], [title]);
  const currentSeason = seasons.find((item) => item.seasonNumber === season) || seasons[0];

  const accessQuery = useQuery<{
    canDownload?: boolean;
    canStore?: boolean;
    creator?: boolean;
    purchaseAvailable?: boolean;
  }>({
    queryKey: ["movie-access", slug],
    queryFn: async () => {
      const response = await fetch(apiUrl(`/api/movies/${encodeURIComponent(slug)}/access`), {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok) return {};
      return (await response.json()) as {
        canDownload?: boolean;
        canStore?: boolean;
        creator?: boolean;
        purchaseAvailable?: boolean;
      };
    },
    enabled: Boolean(title),
  });

  const episodesQuery = useQuery<{ episodes: Episode[] }>({
    queryKey: ["season", slug, season],
    queryFn: async () => {
      const response = await fetch(
        apiUrl(`/api/titles/${encodeURIComponent(slug)}/season/${season}`),
      );
      if (!response.ok) throw new Error("season failed");
      return (await response.json()) as { episodes: Episode[] };
    },
    enabled: Boolean(title && title.type === "tv" && seasons.length > 0),
  });

  const downloadsQuery = useQuery<{ items: DownloadItem[] }>({
    queryKey: ["downloads", slug],
    queryFn: async () => {
      const response = await fetch(
        apiUrl(`/api/movies/downloads?slug=${encodeURIComponent(slug)}`),
        { cache: "no-store", credentials: "same-origin" },
      );
      if (!response.ok) return { items: [] };
      return (await response.json()) as { items: DownloadItem[] };
    },
    enabled: Boolean(title && accessQuery.data?.canDownload),
    staleTime: 0,
    refetchInterval: (query) => {
      const items = query.state.data?.items || [];
      return items.some((item) => ["queued", "downloading", "processing"].includes(item.status))
        ? 1200
        : false;
    },
  });

  const trailerQuery = useQuery<{ trailers: TrailerSource[] }>({
    queryKey: ["trailer", slug],
    queryFn: async () => {
      const response = await fetch(apiUrl(`/api/trailer/${encodeURIComponent(slug)}`), {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok) return { trailers: [] };
      return (await response.json()) as { trailers: TrailerSource[] };
    },
    enabled: Boolean(title),
    staleTime: 10 * 60 * 1000,
  });

  const downloadItems = downloadsQuery.data?.items || [];
  const activeDownloads = downloadItems.filter((item) =>
    ["queued", "downloading", "processing"].includes(item.status),
  ).length;

  useEffect(() => {
    const items = downloadsQuery.data?.items || [];
    for (const item of items) {
      const previous = downloadStatusRef.current[item.id];
      const wasActive = previous === "queued" || previous === "downloading" || previous === "processing";
      if (item.status === "done" && item.url && wasActive) {
        triggerBrowserDownload(item.url);
      }
      downloadStatusRef.current[item.id] = item.status;
    }
  }, [downloadsQuery.data]);

  useEffect(() => {
    seasonTouchedRef.current = false;
    let alive = true;
    setProgressReady(false);
    ensureServerStateHydrated()
      .catch(() => {})
      .finally(() => {
        if (alive) setProgressReady(true);
      });
    return () => {
      alive = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!title || title.type !== "tv") return;
    const wanted = Number(searchParams.get("s") || 0);
    if (wanted > 0) setSeason(wanted);
  }, [title, searchParams]);

  useEffect(() => {
    if (!title || title.type !== "tv") return;
    if (!progressReady || seasonTouchedRef.current) return;
    if (Number(searchParams.get("s") || 0) > 0) return;
    const saved = progressMap[title.slug];
    const savedSeason = Number(saved?.season || 0);
    if (saved?.type === "tv" && savedSeason > 0) setSeason(savedSeason);
  }, [title, progressMap, searchParams, progressReady]);

  useEffect(() => {
    if (!title) return;
    if (searchParams.get("play") === "1") {
      const params = new URLSearchParams();
      if (title.type === "tv") {
        const saved = progressMap[title.slug];
        const savedSeason = saved?.type === "tv" ? Number(saved.season || 0) : 0;
        const savedEpisode = saved?.type === "tv" ? Number(saved.episode || 0) : 0;
        params.set("s", String(Number(searchParams.get("s") || 0) || savedSeason || 1));
        params.set("e", String(Number(searchParams.get("e") || 0) || savedEpisode || 1));
      }
      params.set("source", "Online");
      router.replace(`/ver/${title.type}/${title.slug}?${params.toString()}`);
      return;
    }
    if (searchParams.get("select") !== "1") return;
    setSourcesOpen(true);
    const params = new URLSearchParams(searchParams.toString());
    params.delete("select");
    const query = params.toString();
    const base = title.type === "movie" ? `/pelicula/${title.slug}` : `/serie/${title.slug}`;
    router.replace(`${base}${query ? `?${query}` : ""}`);
  }, [title, searchParams, router, progressMap]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 1800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!title || title.type === type) return;
    const correct = title.type === "movie" ? "pelicula" : "serie";
    router.replace(`/${correct}/${title.slug}${window.location.search || ""}`);
  }, [title, type, router]);

  if (titleQuery.isLoading || (titleQuery.isError && titleQuery.isFetching)) {
    return (
      <main className="page-wrap" style={{ paddingTop: 120 }}>
        <div className="detail-grid">
          <div className="skeleton detail-poster" />
          <div>
            <div className="skeleton skeleton-line" style={{ width: 180, height: 14 }} />
            <div className="skeleton skeleton-line" style={{ width: "70%", height: 54, marginTop: 16 }} />
            <div className="skeleton skeleton-line" style={{ width: "44%", height: 14, marginTop: 16 }} />
            <div className="skeleton skeleton-line" style={{ width: "92%", height: 14, marginTop: 24 }} />
            <div className="skeleton skeleton-line" style={{ width: "80%", height: 14, marginTop: 8 }} />
          </div>
        </div>
      </main>
    );
  }

  if (title && title.type !== type) {
    return (
      <main className="page-wrap page-main">
        <div className="empty-state">
          <strong>{t("loading")}</strong>
        </div>
      </main>
    );
  }

  if (titleQuery.isError || !title) {
    return (
      <main className="page-wrap page-main">
        <div className="empty-state">
          <strong>{t("errorTitle")}</strong>
          {t("errorHint")}
          <div style={{ marginTop: 14, display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
            <button type="button" className="btn btn-small btn-primary" onClick={() => void titleQuery.refetch()}>
              {t("retry")}
            </button>
            <Link href="/" className="btn btn-small">
              {t("backHome")}
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const seed = `${title.type}-${title.id}`;
  const episodes = episodesQuery.data?.episodes || currentSeason?.episodes || [];
  const selectedEpisode = title.type === "tv" ? Number(searchParams.get("e") || 0) || 0 : 0;
  const currentEpisode =
    selectedEpisode > 0
      ? episodes.find((item) => item.episodeNumber === selectedEpisode)
      : undefined;
  const storedProgress = progressMap[title.slug];
  const progress = progressReady ? storedProgress : undefined;
  const resumeEntry =
    title.type === "tv" &&
    progress?.type === "tv" &&
    Number(progress.season) > 0 &&
    Number(progress.episode) > 0
      ? progress
      : null;
  const savedSeason = Number(resumeEntry?.season || 0);
  const savedEpisode = Number(resumeEntry?.episode || 0);
  const playSeason = title.type === "tv" ? season : undefined;
  const playEpisode =
    title.type === "tv"
      ? selectedEpisode > 0
        ? selectedEpisode
        : currentEpisode?.episodeNumber || savedEpisode || episodes[0]?.episodeNumber || 1
      : undefined;
  const isResuming =
    Boolean(progress) &&
    (title.type !== "tv" ||
      (Boolean(resumeEntry) && (selectedEpisode === 0 || selectedEpisode === savedEpisode)));
  const playButtonLabel = !progressReady
    ? t("loading")
    : title.type === "tv"
      ? isResuming
        ? `${t("resume")} T${playSeason || savedSeason || 1} E${playEpisode || 1}`
        : `Watch S${playSeason || 1} E${playEpisode || 1}`
      : isResuming
        ? t("resume")
        : "Watch";
  const movieAccess = accessQuery.data;
  const showDownloadButton =
    !movieAccess ||
    Boolean(movieAccess.creator || movieAccess.canDownload || movieAccess.purchaseAvailable);
  const playUrl = (sourceKey: string) => {
    const params = new URLSearchParams();
    if (playSeason) params.set("s", String(playSeason));
    if (playEpisode) params.set("e", String(playEpisode));
    if (sourceKey) params.set("source", sourceKey);
    const query = params.toString();
    return `/ver/${title.type}/${title.slug}${query ? `?${query}` : ""}`;
  };

  const openPlay = () => {
    if (!progressReady) return;
    setSourcesOpen(true);
  };

  const onPlaySource = (sourceKey: string) => {
    saveSourcePref(title.slug, sourceKey);
    setSelectedSource(sourceKey);
    setSourcesOpen(false);
    router.push(playUrl(sourceKey));
  };

  const youtubeFallback: TrailerSource[] = title.trailerKeys?.length
    ? title.trailerKeys.map((id) => ({ provider: "youtube" as const, id }))
    : title.trailerKey
      ? [{ provider: "youtube" as const, id: title.trailerKey }]
      : [];
  const trailerList: TrailerSource[] = trailerQuery.data
    ? trailerQuery.data.trailers.length
      ? trailerQuery.data.trailers
      : youtubeFallback
    : trailerQuery.isLoading
      ? []
      : youtubeFallback;
  const activeTrailer =
    trailerList.find((trailer) => `${trailer.provider}:${trailer.id}` !== trailerFailedKey) || null;

  const markWatched = () => {
    removeProgress(title.slug);
    setToast(t("watched"));
  };

  const startDownload = async (seasonNumber?: number, episodeNumber?: number) => {
    if (!title) return;
    const pendingKey =
      seasonNumber && episodeNumber ? `ep:${seasonNumber}:${episodeNumber}` : "movie";
    setDownloadPending(pendingKey);
    try {
      const accessRes = await fetch(apiUrl(`/api/movies/${encodeURIComponent(title.slug)}/access`), {
        cache: "no-store",
        credentials: "same-origin",
      });
      const access = (await accessRes.json().catch(() => ({}))) as {
        canDownload?: boolean;
        buyUrl?: string;
      };
      if (!access.canDownload) {
        window.location.href = access.buyUrl || "/shop/peliculas";
        return;
      }
      const params = new URLSearchParams({ check: "1" });
      if (seasonNumber && episodeNumber) {
        params.set("s", String(seasonNumber));
        params.set("e", String(episodeNumber));
      }
      const res = await fetch(
        apiUrl(`/api/movies/${encodeURIComponent(title.slug)}/download?${params.toString()}`),
        { cache: "no-store", credentials: "same-origin" },
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        url?: string;
        error?: string;
        message?: string;
        buyUrl?: string;
        job?: { id?: string; status?: string; error?: string; message?: string };
      };
      if (res.status === 403 && data.buyUrl) {
        window.location.href = data.buyUrl;
        return;
      }
      if (!res.ok) {
        setToast(data.message || "No hay fuente descargable para este título.");
        return;
      }
      if (data.url) {
        triggerBrowserDownload(data.url);
        return;
      }
      if (data.job?.status === "error") {
        setToast(data.job.message || "No se pudo preparar la descarga.");
      }
      await downloadsQuery.refetch();
    } catch {
      setToast("No se pudo iniciar la descarga.");
    } finally {
      setDownloadPending("");
    }
  };

  const startSeasonDownload = async (seasonNumber: number) => {
    if (!title) return;
    const pendingKey = `season:${seasonNumber}`;
    setDownloadPending(pendingKey);
    try {
      const accessRes = await fetch(apiUrl(`/api/movies/${encodeURIComponent(title.slug)}/access`), {
        cache: "no-store",
        credentials: "same-origin",
      });
      const access = (await accessRes.json().catch(() => ({}))) as {
        canDownload?: boolean;
        buyUrl?: string;
      };
      if (!access.canDownload) {
        window.location.href = access.buyUrl || "/shop/peliculas";
        return;
      }
      const res = await fetch(
        apiUrl(`/api/movies/${encodeURIComponent(title.slug)}/download-season`),
        {
          method: "POST",
          cache: "no-store",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ season: seasonNumber }),
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        buyUrl?: string;
      };
      if (res.status === 403 && data.buyUrl) {
        window.location.href = data.buyUrl;
        return;
      }
      if (!res.ok) {
        setToast(data.message || "No se pudo iniciar la descarga de la temporada.");
        return;
      }
      await downloadsQuery.refetch();
    } catch {
      setToast("No se pudo iniciar la descarga de la temporada.");
    } finally {
      setDownloadPending("");
    }
  };

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setToast(t("copied"));
    } catch {
      setToast(window.location.href);
    }
  };

  const filteredEpisodes = [...episodes]
    .filter((episode) => {
      const q = episodeSearch.trim().toLowerCase();
      if (!q) return true;
      return `${episode.episodeNumber} ${episode.name}`.toLowerCase().includes(q);
    })
    .sort((a, b) =>
      episodeSort === "oldest"
        ? a.episodeNumber - b.episodeNumber
        : b.episodeNumber - a.episodeNumber,
    );

  const seasonCount = title.numberOfSeasons || seasons.length || 1;
  const episodeCount =
    title.numberOfEpisodes ||
    seasons.reduce(
      (total, item) => total + (item.episodeCount || item.episodes?.length || 0),
      0,
    );

  return (
    <>
      <main className="mx-auto w-full max-w-none px-3 pb-20 pt-20 sm:px-5 sm:pt-24 lg:px-6">
        <div className="pd-detail-banner relative mb-5 w-full overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.03]">
          <img
            src={mediaUrl(title.backdropPath || title.posterPath, "backdrop", 1600, "webp", `${seed}-hero`)}
            alt=""
            width={1920}
            height={1080}
            loading="eager"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <TransitionLink href="/" className="pd-hero-back" aria-label="Back" title="Back">
            <Icon name="arrowLeft" size={18} />
          </TransitionLink>
          <div className="pd-hero-bottom">
            <div className="pd-hero-left">
              <h1 className="pd-hero-title">
                {title.logoPath ? (
                  <img src={mediaUrl(title.logoPath, "logo", 500, "webp", `${seed}-logo`)} alt={title.title} className="block max-h-[112px] w-auto max-w-full object-contain object-left" />
                ) : (
                  title.title
                )}
              </h1>
              <div className="pd-hero-meta">
                <span className="rating"><RatingStar size={15} /> {formatRating(title.rating)}</span>
                <span>{title.year}</span>
                {title.type === "tv" ? (
                  <>
                    <span>{seasonCount} Season{seasonCount === 1 ? "" : "s"}</span>
                    <span>{episodeCount} Episode{episodeCount === 1 ? "" : "s"}</span>
                  </>
                ) : (
                  formatRuntime(title.runtime || 0) ? <span>{formatRuntime(title.runtime || 0)}</span> : null
                )}
                {title.certification ? <span>{title.certification}</span> : null}
                <span>{title.type === "movie" ? "Movie" : "TV show"}</span>
                {(title.genres || []).map((genre) => (
                  <TransitionLink
                    key={genre.id}
                    href={`/genero/${genre.id}`}
                    className="pd-genre-chip pd-genre-chip-sm"
                    aria-label={`${t("genre")}: ${genre.name}`}
                  >
                    {genre.name}
                  </TransitionLink>
                ))}
              </div>
            </div>
            <div className="pd-detail-actions">
              <button type="button" className="pd-watch" onClick={openPlay} disabled={!progressReady} aria-busy={!progressReady}>
                <span className="pd-watch-disc" aria-hidden="true">
                  <Icon name="play" size={16} />
                </span>
                <span>{playButtonLabel}</span>
              </button>
              <button type="button" className="pd-ghost-btn" onClick={() => watchlist.toggle(title.slug)} aria-label="My list" title="My list">
                <Icon key={watchlist.has(title.slug) ? "check" : "plus"} name={watchlist.has(title.slug) ? "check" : "plus"} size={22} className="pd-icon-swap" />
              </button>
              {showDownloadButton ? (
                <button
                  type="button"
                  className="pd-ghost-btn"
                  onClick={() =>
                    void startDownload(
                      title.type === "tv" ? playSeason : undefined,
                      title.type === "tv" ? playEpisode : undefined,
                    )
                  }
                  disabled={
                    downloadPending ===
                    (title.type === "tv" && playSeason && playEpisode
                      ? `ep:${playSeason}:${playEpisode}`
                      : "movie")
                  }
                  aria-label="Descargar"
                  title={title.type === "tv" ? "Descargar episodio" : "Descargar"}
                >
                  <Icon name="download" size={22} />
                </button>
              ) : null}
              <button type="button" className="pd-ghost-btn" onClick={() => setTrailerOpen(true)} aria-label="Trailer" title="Trailer">
                <Icon name="film" size={22} />
              </button>
              <button type="button" className="pd-ghost-btn" onClick={share} aria-label="Copy link" title="Copy link">
                <Icon name="shareNodes" size={22} />
              </button>
              <Link href={`/ver/${title.type}/${title.slug}/sala`} className="pd-ghost-btn" aria-label="Watch party" title="Watch party">
                <Icon name="people" size={22} />
              </Link>
            </div>
          </div>
        </div>

        <div className="pd-detail-secondary mb-4 flex flex-wrap items-center gap-2">
          {progress ? (
            <button type="button" className="pd-secondary-btn" onClick={() => { removeProgress(title.slug); setToast("Quitado de Continuar."); }} title={t("removeFromContinue")}>
              <Icon name="close" size={15} />
              {t("removeFromContinue")}
            </button>
          ) : null}
          <button type="button" className="pd-secondary-btn" onClick={markWatched} title="Marcar vista">
            <Icon name="check" size={15} />
            Marcar vista
          </button>
        </div>

        {downloadItems.length > 0 || downloadPending ? (
          <section className="pd-downloads" aria-label="Descargas">
            <div className="pd-downloads-head">
              <span className="pd-downloads-title">
                <Icon name="download" size={15} />
                Descargas
              </span>
              <span className="pd-downloads-count">
                {activeDownloads > 0 ? `${activeDownloads} en curso` : downloadPending ? "Iniciando…" : "Listas"}
              </span>
            </div>
            <div className="pd-downloads-list">
              {downloadItems.length === 0 && downloadPending ? (
                <div className="pd-download-row">
                  <div className="pd-download-main">
                    <div className="pd-download-top">
                      <strong>{title.title}</strong>
                      <span>En cola</span>
                    </div>
                    <div className="pd-download-bar">
                      <i style={{ transform: "scaleX(0.02)" }} />
                    </div>
                  </div>
                </div>
              ) : null}
              {downloadItems.map((item) => {
                const label =
                  item.season && item.episode
                    ? `T${item.season} E${item.episode}${item.episodeName ? ` · ${item.episodeName}` : ""}`
                    : item.title;
                const statusLabel =
                  item.status === "queued"
                    ? "En cola"
                    : item.status === "downloading"
                      ? "Descargando"
                      : item.status === "processing"
                        ? "Empaquetando"
                        : item.status === "done"
                          ? "Listo"
                          : item.status === "paused"
                            ? "Pausado"
                            : "Error";
                const progress = Math.max(0, Math.min(100, Number(item.progress) || 0));
                return (
                  <div key={item.id} className={`pd-download-row is-${item.status}`}>
                    <div className="pd-download-main">
                      <div className="pd-download-top">
                        <strong>{label}</strong>
                        <span>
                          {statusLabel}
                          {item.status === "downloading" ? ` · ${progress}%` : ""}
                        </span>
                      </div>
                      <div className="pd-download-bar" aria-hidden="true">
                        <i style={{ transform: `scaleX(${progress / 100})` }} />
                      </div>
                      {item.message || item.error ? (
                        <p className="pd-download-msg">
                          {item.status === "error" ? item.message || item.error : item.message}
                        </p>
                      ) : null}
                    </div>
                    {item.status === "done" && item.url ? (
                      <a className="btn btn-small btn-primary" href={item.url}>
                        <Icon name="download" size={14} />
                        Descargar
                      </a>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}

        <section className="pd-detail-content relative z-10 overflow-hidden rounded-2xl border-0 bg-gradient-to-t from-black via-black/90 to-transparent p-4 sm:p-6 lg:p-8">
          <div className="relative z-[1]">
            <div className="mt-0 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
              <div className="min-w-0">
                {title.tagline ? <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{title.tagline}</h2> : null}
                <p className={`mt-3 max-w-[720px] text-[19px] leading-relaxed text-white/65 ${expanded ? "" : "line-clamp-3"}`}>{title.overview || t("noDescription")}</p>
                {title.overview && title.overview.length > 180 ? (
                  <button type="button" className="mt-1 text-[14px] text-white/45 hover:text-white" onClick={() => setExpanded((value) => !value)}>
                    {expanded ? "Read less" : "Read more"}
                  </button>
                ) : null}

                {(title.genres || []).length > 0 ? (
                  <nav className="pd-detail-genres mt-5" aria-label={t("genres")}>
                    <span className="pd-detail-genres-label">{t("genres")}</span>
                    <div className="flex flex-wrap gap-2">
                      {(title.genres || []).map((genre) => (
                        <TransitionLink
                          key={genre.id}
                          href={`/genero/${genre.id}`}
                          className="pd-genre-chip"
                        >
                          {genre.name}
                        </TransitionLink>
                      ))}
                    </div>
                  </nav>
                ) : null}

                {(title.cast || []).length > 0 ? (
                  <div className="mt-8">
                    <h3 className="mb-4 text-[18px] font-semibold text-white/75">Cast</h3>
                    <div className="scrollbar-hide flex gap-5 overflow-x-auto pb-2">
                      {(title.cast || []).slice(0, 8).map((member) => (
                        <Link key={`${member.id}-${member.name}`} href={`/persona/${member.id}`} className="group w-[104px] shrink-0 text-center">
                          <span className="mx-auto block h-[96px] w-[96px] overflow-hidden rounded-full border border-white/10 bg-white/[0.06]">
                            <img src={mediaUrl(member.profilePath, "profile", 240, "webp", member.name)} alt={`Foto de ${member.name}`} width={240} height={240} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                          </span>
                          <span className="mt-2 block truncate text-[13px] text-white/75">{member.name}</span>
                        </Link>
                      ))}
                      {(title.cast || []).length > 8 ? (
                        <span className="flex h-[96px] w-[96px] shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-[14px] text-white/50">+{(title.cast || []).length - 8}</span>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>

              <aside className="rounded-xl border border-white/[0.07] bg-black/30 p-4 text-[15px]">
                {[
                  ["Score", `${formatRating(title.rating)}${title.voteCount ? ` from ${title.voteCount.toLocaleString()} votes` : ""}`],
                  title.type === "tv" ? ["Created by", (title.createdBy || []).join(", ")] : ["Directed by", (title.directors || []).join(", ")],
                  ["Status", title.status || ""],
                  title.type === "tv" ? ["First aired", title.releaseDate || ""] : ["Released", title.releaseDate || ""],
                  title.type === "tv" ? ["Last aired", title.lastAirDate || ""] : ["Runtime", title.runtime ? formatRuntime(title.runtime) : ""],
                  title.type === "tv" ? ["Episodes", title.numberOfEpisodes ? String(title.numberOfEpisodes) : ""] : ["Writers", (title.writers || []).join(", ")],
                  title.type === "tv" ? ["Network", (title.networks || []).map((n) => n.name).join(", ")] : ["Studio", (title.productionCompanies || []).map((c) => c.name).join(", ")],
                  ["Country", (title.productionCountries || []).join(", ")],
                  ["Language", (title.spokenLanguages || []).join(", ")],
                ]
                  .filter(([, value]) => Boolean(value))
                  .map(([label, value]) => (
                    <div key={String(label)} className="flex items-start justify-between gap-4 border-b border-white/[0.06] py-2.5 last:border-0">
                      <span className="shrink-0 text-white/40">{label}</span>
                      <span className="text-right text-white/75">{value}</span>
                    </div>
                  ))}
                {(title.watchProviders || []).length > 0 ? (
                  <div className="mt-4 border-t border-white/[0.06] pt-4">
                    <p className="mb-2 text-[13px] uppercase tracking-wider text-white/35">Disponible en</p>
                    <div className="flex flex-wrap gap-2">
                      {(title.watchProviders || []).map((provider) => (
                        <span key={provider.id} className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.05] px-2 py-1.5 text-[14px] text-white/75" title={provider.name}>
                          {provider.logoPath ? (
                            <img src={mediaUrl(provider.logoPath, "logo", 120, "webp", provider.name)} alt="" width={22} height={22} className="h-[22px] w-[22px] rounded-md object-cover" loading="lazy" />
                          ) : null}
                          {provider.name}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </aside>
            </div>
          </div>
        </section>

        <div className="mt-8 flex items-center gap-6 border-b border-white/[0.07] px-1">
          {title.type === "tv" ? (
            <button type="button" className={`pd-tab-button relative pb-3 text-[17px] font-medium ${tab === "episodes" ? "text-white" : "text-white/40"}`} onClick={() => setTab("episodes")}>
              Episodes
              {tab === "episodes" ? <span className="pd-tab-underline absolute inset-x-0 bottom-0 h-0.5 bg-white" /> : null}
            </button>
          ) : null}
          <button type="button" className={`pd-tab-button relative pb-3 text-[17px] font-medium ${tab === "more" ? "text-white" : "text-white/40"}`} onClick={() => setTab("more")}>
            More like this
            {tab === "more" ? <span className="pd-tab-underline absolute inset-x-0 bottom-0 h-0.5 bg-white" /> : null}
          </button>
          <button type="button" className={`pd-tab-button relative pb-3 text-[17px] font-medium ${tab === "cast" ? "text-white" : "text-white/40"}`} onClick={() => setTab("cast")}>
            Cast
            {tab === "cast" ? <span className="pd-tab-underline absolute inset-x-0 bottom-0 h-0.5 bg-white" /> : null}
          </button>
        </div>

        {title.type === "tv" && tab === "episodes" ? (
          <section className="pd-tab-panel mt-6" key="tab-episodes">
            <div className="flex flex-wrap items-center gap-3">
              <Select
                variant="field"
                ariaLabel="Temporada"
                value={String(season)}
                onChange={(next) => {
                  const nextSeason = Number(next);
                  seasonTouchedRef.current = true;
                  setSeason(nextSeason);
                  router.replace(`/serie/${title.slug}?s=${nextSeason}`, { scroll: false });
                }}
                options={seasons.map((item) => ({
                  value: String(item.seasonNumber),
                  label: item.name || `Season ${item.seasonNumber}`,
                }))}
              />
              <input value={episodeSearch} onChange={(event) => setEpisodeSearch(event.target.value)} placeholder="Find an episode" className="h-9 min-w-[220px] flex-1 rounded-lg border border-white/10 bg-white/[0.05] px-3 text-[15px] text-white outline-none placeholder:text-white/30" />
              <Select
                variant="field"
                ariaLabel="Orden de episodios"
                value={episodeSort}
                onChange={(next) => setEpisodeSort(next as "oldest" | "newest")}
                options={[
                  { value: "oldest", label: "Oldest" },
                  { value: "newest", label: "Newest" },
                ]}
              />
              <div className="flex rounded-lg border border-white/10 bg-white/[0.04] p-1 text-[14px]">
                {(["numbers", "list", "cards"] as const).map((mode) => (
                  <button key={mode} type="button" className={`rounded-md px-2.5 py-1 capitalize ${episodeView === mode ? "bg-white text-black" : "text-white/50"}`} onClick={() => setEpisodeView(mode)}>{mode}</button>
                ))}
              </div>
              {showDownloadButton ? (
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() => void startSeasonDownload(season)}
                  disabled={downloadPending === `season:${season}`}
                  title="Descargar todos los episodios de esta temporada"
                >
                  <Icon name="download" size={14} />
                  {downloadPending === `season:${season}` ? "Preparando…" : "Descargar temporada"}
                </button>
              ) : null}
            </div>

            {episodesQuery.isLoading ? (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {[0, 1, 2, 3].map((index) => <div key={index} className="skeleton h-28 rounded-xl" />)}
              </div>
            ) : episodeView === "numbers" ? (
              <div className="mt-5 flex flex-wrap gap-2">
                {filteredEpisodes.map((episode, index) => (
                  <button key={episode.episodeNumber} type="button" className="pd-stagger-item grid h-10 w-10 place-items-center rounded-lg border border-white/10 bg-white/[0.05] text-[15px] text-white/75 hover:bg-white/15" style={{ "--i": Math.min(index, 8) } as CSSProperties} onClick={() => { setSeason(season); router.replace(`/serie/${title.slug}?s=${season}&e=${episode.episodeNumber}&select=1`); }}>{episode.episodeNumber}</button>
                ))}
              </div>
            ) : (
              <div className={`mt-5 grid gap-3 ${episodeView === "cards" ? "sm:grid-cols-2" : ""}`}>
                {filteredEpisodes.map((episode, index) => (
                  <article key={episode.episodeNumber} className="pd-stagger-item group flex gap-4 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3 transition-colors hover:bg-white/[0.05]" style={{ "--i": Math.min(index, 8) } as CSSProperties}>
                    <div className="relative h-[84px] w-[150px] shrink-0 overflow-hidden rounded-lg bg-white/[0.06]">
                      <img src={mediaUrl(episode.stillPath, "still", 400, "webp", `${title.slug}-s${season}e${episode.episodeNumber}`)} alt="" width={400} height={225} loading="lazy" decoding="async" className="mx-auto h-auto max-h-[82vh] w-full object-contain" />
                      <span className="absolute left-2 top-2 rounded bg-black/70 px-1.5 py-0.5 text-[12px] text-white/80">Episode {episode.episodeNumber}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-[16px] font-semibold text-white/90">{episode.name}</h3>
                      <p className="mt-1 line-clamp-2 text-[14px] leading-relaxed text-white/45">{episode.overview}</p>
                      <p className="mt-1 text-[13px] text-white/30">{episode.runtime ? `${episode.runtime} min` : ""}{episode.airDate ? ` · ${episode.airDate}` : ""}</p>
                    </div>
                    <div className="flex items-center gap-2 self-center">
                      {showDownloadButton ? (
                        <button
                          type="button"
                          className="rounded-full bg-white/10 p-2 text-white/70 transition-colors hover:bg-white hover:text-black"
                          onClick={() => void startDownload(season, episode.episodeNumber)}
                          disabled={downloadPending === `ep:${season}:${episode.episodeNumber}`}
                          aria-label={`Descargar episodio ${episode.episodeNumber}`}
                          title="Descargar episodio"
                        >
                          <Icon name="download" size={14} />
                        </button>
                      ) : null}
                      <button type="button" className="rounded-full bg-white/10 p-2 text-white/70 transition-colors hover:bg-white hover:text-black" onClick={() => { setSeason(season); router.replace(`/serie/${title.slug}?s=${season}&e=${episode.episodeNumber}&select=1`); }} aria-label={`Play episode ${episode.episodeNumber}`}>
                        <Icon name="play" size={14} />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : null}

        {tab === "cast" ? (
          <section className="pd-tab-panel pd-stagger-children mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" key="tab-cast">
            {(title.cast || []).map((member) => (
              <Link key={`${member.id}-${member.name}`} href={`/persona/${member.id}`} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.025] p-3">
                <span className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-white/[0.06]">
                  <img src={mediaUrl(member.profilePath, "profile", 240, "webp", member.name)} alt="" width={240} height={240} loading="lazy" decoding="async" className="mx-auto h-auto max-h-[82vh] w-full object-contain" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[15px] text-white/85">{member.name}</span>
                  <span className="block truncate text-[13px] text-white/40">{member.character}</span>
                </span>
              </Link>
            ))}
          </section>
        ) : null}

        {tab === "more" ? (
          <section className="pd-tab-panel mt-6" key="tab-more">
            <p className="text-[15px] text-white/40">More titles coming from the catalogue.</p>
          </section>
        ) : null}
      </main>

      {sourcesPresence.mounted ? (
        <SourcePanel
          title={title}
          season={playSeason}
          episode={playEpisode}
          selected={selectedSource}
          onSelect={setSelectedSource}
          onPlay={onPlaySource}
          onClose={() => setSourcesOpen(false)}
          playLabel={t("play")}
          closing={sourcesPresence.exiting}
        />
      ) : null}

      {trailerPresence.mounted ? (
        <Modal title={t("trailer")} subtitle={title.title} onClose={() => setTrailerOpen(false)} closing={trailerPresence.exiting}>
          {activeTrailer ? (
            <TrailerPlayer
              key={`${activeTrailer.provider}-${activeTrailer.id}`}
              trailer={activeTrailer}
              mode="modal"
              onError={() =>
                setTrailerFailedKey(`${activeTrailer.provider}:${activeTrailer.id}`)
              }
            />
          ) : trailerQuery.isLoading ? (
            <p className="mono">{t("loading")}</p>
          ) : (
            <p className="mono">{t("trailerNotAvailable")}</p>
          )}
        </Modal>
      ) : null}

      {toast ? (
        <div className="pd-toast" role="status" style={{ position: "fixed", left: "50%", bottom: 24, transform: "translateX(-50%)", zIndex: 300, padding: "10px 14px", borderRadius: 999, border: "1px solid var(--color-border)", background: "var(--color-surface)", fontSize: 13 }}>
          {toast}
        </div>
      ) : null}
    </>
  );
}
