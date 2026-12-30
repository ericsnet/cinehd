"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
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
  removeProgress,
  saveProgress,
  saveSourcePref,
  useLang,
  useProgressMap,
  useWatchlist,
} from "@/lib/client";
import { translate } from "@/lib/i18n";
import { Icon } from "./Icon";
import { Modal } from "./Modal";
import { SourcePanel } from "./SourcePanel";

const POSTER_WIDTHS = [240, 400, 600, 800, 1200];
const BACKDROP_WIDTHS = [600, 800, 1200];
const PROFILE_WIDTHS = [120, 240];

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
  const [toast, setToast] = useState("");
  const [season, setSeason] = useState(1);
  const [selectedSource, setSelectedSource] = useState("");
  const [movieBusy, setMovieBusy] = useState("");
  const [storeMessage, setStoreMessage] = useState("");
  const [tab, setTab] = useState<"episodes" | "more" | "cast">("episodes");
  const [episodeSearch, setEpisodeSearch] = useState("");
  const [episodeSort, setEpisodeSort] = useState<"oldest" | "newest">("oldest");
  const [episodeView, setEpisodeView] = useState<"numbers" | "list" | "cards">("cards");

  const titleQuery = useQuery<Title>({
    queryKey: ["title", slug],
    queryFn: async () => {
      const response = await fetch(apiUrl(`/api/titles/${encodeURIComponent(slug)}`));
      if (!response.ok) throw new Error("notfound");
      return (await response.json()) as Title;
    },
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

  useEffect(() => {
    if (!title) return;
    if (title.type !== "tv") return;
    const wanted = Number(searchParams.get("s") || 0);
    if (wanted > 0) setSeason(wanted);
  }, [title, searchParams]);

  useEffect(() => {
    if (!title) return;
    if (searchParams.get("play") === "1") {
      const params = new URLSearchParams();
      if (title.type === "tv") {
        params.set("s", String(Number(searchParams.get("s") || 1) || 1));
        params.set("e", String(Number(searchParams.get("e") || 1) || 1));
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
  }, [title, searchParams, router]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 1800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  if (titleQuery.isLoading) {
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

  if (titleQuery.isError || !title || title.type !== type) {
    return (
      <main className="page-wrap page-main">
        <div className="empty-state">
          <strong>{t("errorTitle")}</strong>
          {t("errorHint")}
          <div style={{ marginTop: 14 }}>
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
  const selectedEpisode = title.type === "tv" ? Number(searchParams.get("e") || 0) : 0;
  const currentEpisode =
    selectedEpisode > 0
      ? episodes.find((item) => item.episodeNumber === selectedEpisode)
      : undefined;
  const playSeason = title.type === "tv" ? season : undefined;
  const playEpisode =
    title.type === "tv"
      ? selectedEpisode > 0
        ? selectedEpisode
        : currentEpisode?.episodeNumber || episodes[0]?.episodeNumber || 1
      : undefined;
  const progress = progressMap[title.slug];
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
    setSourcesOpen(true);
  };

  const onPlaySource = (sourceKey: string) => {
    saveSourcePref(title.slug, sourceKey);
    setSelectedSource(sourceKey);
    setSourcesOpen(false);
    router.push(playUrl(sourceKey));
  };

  const markWatched = () => {
    removeProgress(title.slug);
    setToast(t("watched"));
  };

  const movieAction = async (action: "download" | "store") => {
    if (movieBusy) return;
    setMovieBusy(action);
    setStoreMessage("");
    try {
      const accessRes = await fetch(apiUrl(`/api/movies/${encodeURIComponent(title.slug)}/access`), {
        cache: "no-store",
        credentials: "same-origin",
      });
      const access = (await accessRes.json()) as {
        canDownload?: boolean;
        canStore?: boolean;
        buyUrl?: string;
      };
      const allowed = action === "download" ? access.canDownload : access.canStore;
      if (!allowed) {
        setToast("Te llevamos a la tienda de películas…");
        window.location.href = access.buyUrl || "/shop/peliculas";
        return;
      }
      if (action === "download") {
        const dlParams = new URLSearchParams({ check: "1" });
        if (playSeason) dlParams.set("s", String(playSeason));
        if (playEpisode) dlParams.set("e", String(playEpisode));
        const res = await fetch(
          apiUrl(`/api/movies/${encodeURIComponent(title.slug)}/download?${dlParams.toString()}`),
          { cache: "no-store", credentials: "same-origin" },
        );
        let data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          url?: string;
          embed?: boolean;
          pending?: boolean;
          error?: string;
          buyUrl?: string;
          message?: string;
          job?: { status?: string; message?: string; progress?: number; error?: string };
        };
        if (res.status === 403 && data.buyUrl) {
          window.location.href = data.buyUrl;
          return;
        }
        if (!res.ok) {
          setToast(data.message || t("downloadNoSource"));
          return;
        }
        if (data.pending) {
          setStoreMessage(data.job?.message || "Preparando descarga…");
          let finished = false;
          for (let i = 0; i < 240; i += 1) {
            await new Promise((resolve) => window.setTimeout(resolve, 1500));
            const poll = await fetch(apiUrl(`/api/movies/jobs/${encodeURIComponent(title.slug)}`), {
              cache: "no-store",
              credentials: "same-origin",
            });
            if (!poll.ok) continue;
            const job = (await poll.json()) as {
              status?: string;
              message?: string;
              progress?: number;
              error?: string;
            };
            if (job.status === "done") {
              finished = true;
              break;
            }
            if (job.status === "error" || job.status === "paused") {
              setStoreMessage(job.message || job.error || t("downloadNoSource"));
              return;
            }
            setStoreMessage(`${job.message || "Preparando descarga…"}${job.progress ? ` · ${job.progress}%` : ""}`);
          }
          if (!finished) {
            setStoreMessage("La descarga sigue preparándose en segundo plano.");
            return;
          }
          const retry = await fetch(
            apiUrl(`/api/movies/${encodeURIComponent(title.slug)}/download?${dlParams.toString()}`),
            { cache: "no-store", credentials: "same-origin" },
          );
          data = (await retry.json().catch(() => ({}))) as typeof data;
          if (!retry.ok || !data.url) {
            setToast(data.message || t("downloadNoSource"));
            return;
          }
          setStoreMessage("");
        }
        if (!data.url) {
          setToast(data.message || t("downloadNoSource"));
          return;
        }
        if (data.embed) {
          const link = document.createElement("a");
          link.href = data.url;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          document.body.appendChild(link);
          link.click();
          link.remove();
          setToast("Abriendo enlace…");
        } else {
          window.location.href = data.url;
        }
        return;
      }
      const res = await fetch(apiUrl(`/api/movies/${encodeURIComponent(title.slug)}/store`), {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
        buyUrl?: string;
        job?: { status?: string; message?: string; progress?: number; error?: string };
      };
      if (res.status === 403 && data.buyUrl) {
        window.location.href = data.buyUrl;
        return;
      }
      if (!res.ok) {
        setStoreMessage(data.message || t("storageNoSource"));
        return;
      }
      const updateJob = (job: { status?: string; message?: string; progress?: number; error?: string }) => {
        if (!job) return;
        if (job.status === "done") {
          setStoreMessage(t("storedMovie"));
        } else if (job.status === "error" || job.status === "paused") {
          setStoreMessage(job.message || job.error || t("storageNoSource"));
        } else {
          const pct = Number(job.progress || 0);
          setStoreMessage(`${job.message || t("storingMovie")}${pct > 0 ? ` · ${pct}%` : ""}`);
        }
      };
      updateJob(data.job || {});
      if (data.job?.status && !["done", "error", "paused"].includes(data.job.status)) {
        for (let i = 0; i < 180; i += 1) {
          await new Promise((resolve) => window.setTimeout(resolve, 1500));
          const poll = await fetch(apiUrl(`/api/movies/jobs/${encodeURIComponent(title.slug)}`), {
            cache: "no-store",
            credentials: "same-origin",
          });
          if (!poll.ok) continue;
          const job = (await poll.json()) as { status?: string; message?: string; progress?: number; error?: string };
          updateJob(job);
          if (job.status === "done" || job.status === "error" || job.status === "paused") break;
        }
      }
    } catch {
      setStoreMessage(t("storageNoSource"));
    } finally {
      setMovieBusy("");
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

  return (
    <>
      <main className="mx-auto w-full max-w-none px-3 pb-20 pt-20 sm:px-5 sm:pt-24 lg:px-6">
        <Link href="/" className="mb-5 inline-flex items-center gap-2 text-[13px] text-white/50 transition-colors hover:text-white">
          <Icon name="arrowLeft" size={16} />
          Back
        </Link>

        <div className="relative mb-6 h-[clamp(180px,32vh,480px)] w-full sm:h-[clamp(260px,42vh,480px)] overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.03]">
          <img
            src={mediaUrl(title.backdropPath || title.posterPath, "backdrop", 1600, "webp", `${seed}-hero`)}
            alt=""
            width={1920}
            height={1080}
            loading="eager"
            decoding="async"
            className="mx-auto h-auto max-h-[82vh] w-full object-contain"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/10 to-transparent" />
        </div>

        <section className="relative z-10 -mt-36 overflow-hidden rounded-2xl border-0 bg-gradient-to-t from-black via-black/90 to-transparent p-4 sm:p-6 lg:p-8">
          <div className="relative z-[1]">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0 max-w-[760px]">
                <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-5xl">
                  {title.logoPath ? (
                    <img src={mediaUrl(title.logoPath, "logo", 500, "webp", `${seed}-logo`)} alt={title.title} className="block max-h-[118px] w-auto max-w-full object-contain object-left" />
                  ) : (
                    title.title
                  )}
                </h1>
                <div className="mt-3.5 flex flex-wrap items-center gap-2.5 text-[13px] text-white/60">
                  <span className="text-amber-400/80">★ {formatRating(title.rating)}</span>
                  <span>{title.year}</span>
                  <span>{title.type === "tv" ? `${title.numberOfSeasons || seasons.length || 1} Season${(title.numberOfSeasons || seasons.length || 1) === 1 ? "" : "s"}` : formatRuntime(title.runtime || 0)}</span>
                  {title.certification ? <span>{title.certification}</span> : null}
                  <span>{title.type === "movie" ? "Movie" : "TV show"}</span>
                  <span className="text-white/45">{(title.genres || []).map((g) => g.name).join(", ")}</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-5 text-[14px] font-semibold text-black transition-colors hover:bg-white/90" onClick={openPlay}>
                  <Icon name="play" size={16} />
                  {title.type === "tv" ? `Watch S${season} E${playEpisode || 1}` : "Watch"}
                </button>
                {progress ? (
                  <button type="button" className="inline-flex h-10 items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-4 text-[13px] text-white/80 transition-colors hover:bg-white/15 hover:text-white" onClick={() => { removeProgress(title.slug); setToast("Has dejado de ver este título."); }} title="Dejar de ver">
                    <Icon name="close" size={16} />
                    Dejar de ver
                  </button>
                ) : null}
                {showDownloadButton ? (
                  <button type="button" className="inline-flex h-10 items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-4 text-[13px] text-white/80 transition-colors hover:bg-white/15 hover:text-white" onClick={() => void movieAction("download")} disabled={movieBusy === "download"} title="Descargar">
                    <Icon name="download" size={16} />
                    Descargar
                  </button>
                ) : null}
                <button type="button" className="grid h-10 w-10 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-white/70 transition-colors hover:bg-white/15 hover:text-white" onClick={markWatched} aria-label="Marcar vista" title="Marcar vista">
                  <Icon name="check" size={17} />
                </button>
                <button type="button" className="grid h-10 w-10 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-white/70 transition-colors hover:bg-white/15 hover:text-white" onClick={() => watchlist.toggle(title.slug)} aria-label="My list" title="My list">
                  <Icon name={watchlist.has(title.slug) ? "check" : "plus"} size={17} />
                </button>
                <button type="button" className="grid h-10 w-10 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-white/70 transition-colors hover:bg-white/15 hover:text-white" onClick={() => setTrailerOpen(true)} aria-label="Trailer" title="Trailer">
                  <Icon name="film" size={17} />
                </button>
                <button type="button" className="grid h-10 w-10 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-white/70 transition-colors hover:bg-white/15 hover:text-white" onClick={share} aria-label="Copy link" title="Copy link">
                  <Icon name="share" size={17} />
                </button>
                {title.type === "tv" ? (
                  <Link href={`/ver/${title.type}/${title.slug}/sala`} className="grid h-10 w-10 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-white/70 transition-colors hover:bg-white/15 hover:text-white" aria-label="Party" title="Party">
                    <Icon name="user" size={17} />
                  </Link>
                ) : null}
              </div>
            </div>

            <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
              <div className="min-w-0">
                {title.tagline ? <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{title.tagline}</h2> : null}
                <p className={`mt-3 max-w-[720px] text-[16px] leading-relaxed text-white/65 ${expanded ? "" : "line-clamp-3"}`}>{title.overview || t("noDescription")}</p>
                {title.overview && title.overview.length > 180 ? (
                  <button type="button" className="mt-1 text-[12px] text-white/45 hover:text-white" onClick={() => setExpanded((value) => !value)}>
                    {expanded ? "Read less" : "Read more"}
                  </button>
                ) : null}

                {(title.cast || []).length > 0 ? (
                  <div className="mt-8">
                    <h3 className="mb-4 text-[15px] font-semibold text-white/75">Cast</h3>
                    <div className="scrollbar-hide flex gap-5 overflow-x-auto pb-2">
                      {(title.cast || []).slice(0, 8).map((member) => (
                        <Link key={`${member.id}-${member.name}`} href={`/persona/${member.id}`} className="group w-[104px] shrink-0 text-center">
                          <span className="mx-auto block h-[96px] w-[96px] overflow-hidden rounded-full border border-white/10 bg-white/[0.06]">
                            <img src={mediaUrl(member.profilePath, "profile", 240, "webp", member.name)} alt={`Foto de ${member.name}`} width={240} height={240} loading="lazy" decoding="async" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                          </span>
                          <span className="mt-2 block truncate text-[11px] text-white/75">{member.name}</span>
                        </Link>
                      ))}
                      {(title.cast || []).length > 8 ? (
                        <span className="flex h-[96px] w-[96px] shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-[12px] text-white/50">+{(title.cast || []).length - 8}</span>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>

              <aside className="rounded-xl border border-white/[0.07] bg-black/30 p-4 text-[13px]">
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
                    <p className="mb-2 text-[11px] uppercase tracking-wider text-white/35">Disponible en</p>
                    <div className="flex flex-wrap gap-2">
                      {(title.watchProviders || []).map((provider) => (
                        <span key={provider.id} className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.05] px-2 py-1.5 text-[12px] text-white/75" title={provider.name}>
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
            <button type="button" className={`relative pb-3 text-[14px] font-medium ${tab === "episodes" ? "text-white" : "text-white/40"}`} onClick={() => setTab("episodes")}>
              Episodes
              {tab === "episodes" ? <span className="absolute inset-x-0 bottom-0 h-0.5 bg-white" /> : null}
            </button>
          ) : null}
          <button type="button" className={`relative pb-3 text-[14px] font-medium ${tab === "more" ? "text-white" : "text-white/40"}`} onClick={() => setTab("more")}>
            More like this
            {tab === "more" ? <span className="absolute inset-x-0 bottom-0 h-0.5 bg-white" /> : null}
          </button>
          <button type="button" className={`relative pb-3 text-[14px] font-medium ${tab === "cast" ? "text-white" : "text-white/40"}`} onClick={() => setTab("cast")}>
            Cast
            {tab === "cast" ? <span className="absolute inset-x-0 bottom-0 h-0.5 bg-white" /> : null}
          </button>
        </div>

        {title.type === "tv" && tab === "episodes" ? (
          <section className="mt-6">
            <div className="flex flex-wrap items-center gap-3">
              <select className="h-9 rounded-lg border border-white/10 bg-white/[0.05] px-3 text-[13px] text-white/75 outline-none" value={season} onChange={(event) => setSeason(Number(event.target.value))}>
                {seasons.map((item) => (
                  <option key={item.seasonNumber} value={item.seasonNumber}>{item.name || `Season ${item.seasonNumber}`}</option>
                ))}
              </select>
              <input value={episodeSearch} onChange={(event) => setEpisodeSearch(event.target.value)} placeholder="Find an episode" className="h-9 min-w-[220px] flex-1 rounded-lg border border-white/10 bg-white/[0.05] px-3 text-[13px] text-white outline-none placeholder:text-white/30" />
              <select className="h-9 rounded-lg border border-white/10 bg-white/[0.05] px-3 text-[13px] text-white/75 outline-none" value={episodeSort} onChange={(event) => setEpisodeSort(event.target.value as "oldest" | "newest")}>
                <option value="oldest">Oldest</option>
                <option value="newest">Newest</option>
              </select>
              <div className="flex rounded-lg border border-white/10 bg-white/[0.04] p-1 text-[12px]">
                {(["numbers", "list", "cards"] as const).map((mode) => (
                  <button key={mode} type="button" className={`rounded-md px-2.5 py-1 capitalize ${episodeView === mode ? "bg-white text-black" : "text-white/50"}`} onClick={() => setEpisodeView(mode)}>{mode}</button>
                ))}
              </div>
            </div>

            {episodesQuery.isLoading ? (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {[0, 1, 2, 3].map((index) => <div key={index} className="h-28 animate-pulse rounded-xl bg-white/[0.04]" />)}
              </div>
            ) : episodeView === "numbers" ? (
              <div className="mt-5 flex flex-wrap gap-2">
                {filteredEpisodes.map((episode) => (
                  <button key={episode.episodeNumber} type="button" className="grid h-10 w-10 place-items-center rounded-lg border border-white/10 bg-white/[0.05] text-[13px] text-white/75 hover:bg-white/15" onClick={() => { setSeason(season); router.replace(`/serie/${title.slug}?s=${season}&e=${episode.episodeNumber}&select=1`); }}>{episode.episodeNumber}</button>
                ))}
              </div>
            ) : (
              <div className={`mt-5 grid gap-3 ${episodeView === "cards" ? "sm:grid-cols-2" : ""}`}>
                {filteredEpisodes.map((episode) => (
                  <article key={episode.episodeNumber} className="group flex gap-4 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3 transition-colors hover:bg-white/[0.05]">
                    <div className="relative h-[84px] w-[150px] shrink-0 overflow-hidden rounded-lg bg-white/[0.06]">
                      <img src={mediaUrl(episode.stillPath, "still", 400, "webp", `${title.slug}-s${season}e${episode.episodeNumber}`)} alt="" width={400} height={225} loading="lazy" decoding="async" className="mx-auto h-auto max-h-[82vh] w-full object-contain" />
                      <span className="absolute left-2 top-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-white/80">Episode {episode.episodeNumber}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-[13px] font-semibold text-white/90">{episode.name}</h3>
                      <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-white/45">{episode.overview}</p>
                      <p className="mt-1 text-[11px] text-white/30">{episode.runtime ? `${episode.runtime} min` : ""}{episode.airDate ? ` · ${episode.airDate}` : ""}</p>
                    </div>
                    <button type="button" className="self-center rounded-full bg-white/10 p-2 text-white/70 transition-colors hover:bg-white hover:text-black" onClick={() => { setSeason(season); router.replace(`/serie/${title.slug}?s=${season}&e=${episode.episodeNumber}&select=1`); }} aria-label={`Play episode ${episode.episodeNumber}`}>
                      <Icon name="play" size={14} />
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : null}

        {tab === "cast" ? (
          <section className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {(title.cast || []).map((member) => (
              <Link key={`${member.id}-${member.name}`} href={`/persona/${member.id}`} className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.025] p-3">
                <span className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-white/[0.06]">
                  <img src={mediaUrl(member.profilePath, "profile", 240, "webp", member.name)} alt="" width={240} height={240} loading="lazy" decoding="async" className="mx-auto h-auto max-h-[82vh] w-full object-contain" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] text-white/85">{member.name}</span>
                  <span className="block truncate text-[11px] text-white/40">{member.character}</span>
                </span>
              </Link>
            ))}
          </section>
        ) : null}

        {tab === "more" ? (
          <section className="mt-6">
            <p className="text-[13px] text-white/40">More titles coming from the catalogue.</p>
          </section>
        ) : null}
      </main>

      {sourcesOpen ? (
        <SourcePanel
          title={title}
          season={playSeason}
          episode={playEpisode}
          selected={selectedSource}
          onSelect={setSelectedSource}
          onPlay={onPlaySource}
          onClose={() => setSourcesOpen(false)}
          playLabel={t("play")}
        />
      ) : null}

      {trailerOpen ? (
        <Modal title={t("trailer")} subtitle={title.title} onClose={() => setTrailerOpen(false)}>
          {title.trailerKey ? (
            <iframe
              className="trailer-video"
              src={`https://www.youtube.com/embed/${encodeURIComponent(title.trailerKey)}?autoplay=1&playsinline=1&rel=0`}
              title={`Tráiler de ${title.title}`}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="origin"
              style={{ width: "100%", aspectRatio: "16 / 9", border: 0 }}
            />
          ) : (
            <p className="mono">{t("trailerNotAvailable")}</p>
          )}
        </Modal>
      ) : null}

      {toast ? (
        <div role="status" style={{ position: "fixed", left: "50%", bottom: 24, transform: "translateX(-50%)", zIndex: 300, padding: "10px 14px", borderRadius: 999, border: "1px solid var(--color-border)", background: "var(--color-surface)", fontSize: 13 }}>
          {toast}
        </div>
      ) : null}
    </>
  );
}
