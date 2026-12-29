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

  return (
    <>
      <section className="detail-hero">
        <div className="detail-backdrop">
          <img
            src={mediaUrl(
              title.backdropPath,
              "backdrop",
              1200,
              "webp",
              `${seed}-backdrop`,
            )}
            alt=""
            width={1920}
            height={1080}
            loading="eager"
            decoding="async"
          />
        </div>
        <div className="page-wrap">
          <div className="detail-grid">
            <div className="detail-poster">
              <img
                src={mediaUrl(title.posterPath, "poster", 400, "webp", seed)}
                srcSet={imgSrcSet(title.posterPath, "poster", POSTER_WIDTHS, "webp", seed)}
                sizes="(max-width: 640px) 140px, 250px"
                alt={`Póster de ${title.title}`}
                width={500}
                height={750}
                loading="eager"
                decoding="async"
              />
            </div>
            <div>
              <p className="kicker">
                {title.type === "movie" ? t("movies") : t("series")}
              </p>
              <h1 className="detail-title">{title.title}</h1>
              <div className="detail-meta">
                <span>{title.year}</span>
                {title.runtime ? <span>{formatRuntime(title.runtime)}</span> : null}
                {title.certification ? <span>{title.certification}</span> : null}
                <span>★ {formatRating(title.rating)}</span>
                {title.demo ? <span>Demo</span> : null}
              </div>
              {title.tagline ? (
                <p className="mono" style={{ marginTop: 10, color: "var(--color-accent)" }}>
                  {title.tagline}
                </p>
              ) : null}
              <p className={`detail-overview${expanded ? "" : " clamped"}`}>
                {title.overview || t("noDescription")}
              </p>
              <button
                type="button"
                className="btn btn-small btn-ghost"
                style={{ marginTop: 8 }}
                onClick={() => setExpanded((value) => !value)}
              >
                {expanded ? "Ver menos" : "Ver más"}
              </button>
              <div className="chips">
                {(title.genres || []).map((genre) => (
                  <Link key={genre.id} href={`/genero/${genre.id}`} className="chip">
                    {genre.name}
                  </Link>
                ))}
              </div>
              <div className="hero-actions" style={{ marginTop: 22 }}>
                <button type="button" className="btn btn-primary" onClick={openPlay}>
                  <Icon name="play" size={16} />
                  {progress ? t("resume") : t("play")}
                </button>
                {progress ? (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      removeProgress(title.slug);
                      setToast("Has dejado de ver esta película.");
                    }}
                  >
                    <Icon name="close" size={16} />
                    {t("stopWatching")}
                  </button>
                ) : null}
                {showDownloadButton ? (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => void movieAction("download")}
                    disabled={movieBusy === "download"}
                  >
                    <Icon name="download" size={16} />
                    {t("downloadMovie")}
                  </button>
                ) : null}
                <button type="button" className="btn" onClick={() => watchlist.toggle(title.slug)}>
                  <Icon name={watchlist.has(title.slug) ? "check" : "plus"} size={16} />
                  {watchlist.has(title.slug) ? t("inList") : t("addList")}
                </button>
                <button type="button" className="btn" onClick={markWatched}>
                  <Icon name="check" size={16} />
                  {t("markWatched")}
                </button>
                <button type="button" className="btn" onClick={share}>
                  <Icon name="share" size={16} />
                  {t("share")}
                </button>
                <button type="button" className="btn" onClick={() => setTrailerOpen(true)}>
                  <Icon name="film" size={16} />
                  {t("trailer")}
                </button>
                {title.type === "tv" ? (
                  <Link href={`/ver/${title.type}/${title.slug}/sala`} className="btn btn-ghost">
                    <Icon name="user" size={16} />
                    {t("watchParty")}
                  </Link>
                ) : null}
              </div>
              {storeMessage ? (
                <p className="mono" role="status" style={{ marginTop: 12, color: "var(--color-accent)" }}>
                  {storeMessage}
                </p>
              ) : null}
              {progress && progress.duration > 0 ? (
                <div style={{ maxWidth: 360, marginTop: 18 }}>
                  <div className="progress-line">
                    <i
                      style={{
                        width: `${Math.min(100, Math.round((progress.time / progress.duration) * 100))}%`,
                      }}
                    />
                  </div>
                  <p className="mono" style={{ marginTop: 6 }}>
                    {Math.round((progress.time / progress.duration) * 100)}% ·{" "}
                    {progress.episode ? `T${progress.season} E${progress.episode}` : "Película"}
                  </p>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      <main className="page-wrap detail-section">
        {title.type === "tv" && seasons.length > 0 ? (
          <section aria-label={t("episodes")}>
            <h2>{t("episodes")}</h2>
            <div className="season-tabs" role="tablist" aria-label={t("seasons")}>
              {seasons.map((item) => (
                <button
                  key={item.seasonNumber}
                  type="button"
                  role="tab"
                  aria-selected={season === item.seasonNumber}
                  className={`season-tab${season === item.seasonNumber ? " active" : ""}`}
                  onClick={() => setSeason(item.seasonNumber)}
                >
                  {item.name || `${t("season")} ${item.seasonNumber}`}
                </button>
              ))}
            </div>
            {episodesQuery.isLoading ? (
              <div className="episode-list">
                {[0, 1, 2, 3].map((index) => (
                  <div key={index} className="skeleton" style={{ height: 118 }} />
                ))}
              </div>
            ) : (
              <div className="episode-list">
                {episodes.map((episode) => {
                  const episodeProgress =
                    progress &&
                    progress.season === season &&
                    progress.episode === episode.episodeNumber
                      ? progress
                      : null;
                  const pct =
                    episodeProgress && episodeProgress.duration > 0
                      ? Math.min(100, Math.round((episodeProgress.time / episodeProgress.duration) * 100))
                      : 0;
                  const episodeSeed = `${title.slug}-s${season}e${episode.episodeNumber}`;
                  return (
                    <article className="episode-card" key={episode.episodeNumber}>
                      <div className="episode-thumb">
                        <img
                          src={mediaUrl(episode.stillPath, "still", 400, "webp", episodeSeed)}
                          alt=""
                          width={400}
                          height={225}
                          loading="lazy"
                          decoding="async"
                        />
                      </div>
                      <div>
                        <p className="episode-name">
                          {episode.episodeNumber}. {episode.name}
                        </p>
                        <p className="episode-overview">{episode.overview}</p>
                        <p className="episode-meta">
                          {episode.runtime ? `${episode.runtime} min` : ""}
                          {episode.airDate ? ` · ${episode.airDate}` : ""}
                        </p>
                        {pct > 0 ? (
                          <div className="progress-line">
                            <i style={{ width: `${pct}%` }} />
                          </div>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        className="btn btn-small btn-primary"
                        onClick={() => {
                          setSeason(season);
                          const params = new URLSearchParams({
                            s: String(season),
                            e: String(episode.episodeNumber),
                            select: "1",
                          });
                          router.replace(`/serie/${title.slug}?${params.toString()}`);
                        }}
                      >
                        <Icon name="play" size={14} />
                        {t("play")}
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ) : null}

        {(title.cast || []).length > 0 ? (
          <section className="detail-section" aria-label={t("cast")}>
            <h2>{t("cast")}</h2>
            <div className="cast-track">
              {(title.cast || []).map((member) => (
                <Link
                  key={`${member.id}-${member.name}`}
                  href={`/persona/${member.id}`}
                  className="cast-card"
                >
                  <span className="cast-photo">
                    <img
                      src={mediaUrl(
                        member.profilePath,
                        "profile",
                        240,
                        "webp",
                        member.name,
                      )}
                      srcSet={imgSrcSet(member.profilePath, "profile", PROFILE_WIDTHS, "webp", member.name)}
                      sizes="92px"
                      alt={`Foto de ${member.name}`}
                      width={240}
                      height={240}
                      loading="lazy"
                      decoding="async"
                    />
                  </span>
                  <span className="cast-name" style={{ display: "block" }}>
                    {member.name}
                  </span>
                  <span className="cast-char" style={{ display: "block" }}>
                    {member.character}
                  </span>
                </Link>
              ))}
            </div>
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
              style={{ width: "100%", aspectRatio: "16 / 9", border: 0 }}
            />
          ) : (
            <p className="mono">{t("trailerNotAvailable")}</p>
          )}
        </Modal>
      ) : null}

      {toast ? (
        <div
          role="status"
          style={{
            position: "fixed",
            left: "50%",
            bottom: 24,
            transform: "translateX(-50%)",
            zIndex: 300,
            padding: "10px 14px",
            borderRadius: 999,
            border: "1px solid var(--color-border)",
            background: "var(--color-surface)",
            fontSize: 13,
          }}
        >
          {toast}
        </div>
      ) : null}
    </>
  );
}
