"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { HomePayload, TitleSummary } from "@/lib/types";
import { apiUrl, formatRating, formatRuntime, mediaUrl } from "@/lib/utils";
import { useLang, useWatchlist } from "@/lib/client";
import { translate } from "@/lib/i18n";
import { Row } from "./Row";
import { TopTen } from "./TopTen";
import { Icon } from "./Icon";
import { AsciiDust } from "./AsciiDust";

export function HomeClient() {
  const [lang] = useLang();
  const t = (key: string) => translate(lang, key);
  const watchlist = useWatchlist();
  const { data, isLoading, isError, refetch } = useQuery<HomePayload>({
    queryKey: ["home", lang],
    queryFn: async () => {
      const response = await fetch(`${apiUrl("/api/home")}?lang=${lang}`);
      if (!response.ok) throw new Error("home failed");
      return (await response.json()) as HomePayload;
    },
  });
  const heroes = (data?.heroes?.length ? data.heroes : data?.hero ? [data.hero] : []);
  const [slideIndex, setSlideIndex] = useState(0);
  const [showTrailer, setShowTrailer] = useState(false);
  const [paused, setPaused] = useState(false);
  const [trailerIndex, setTrailerIndex] = useState(0);
  const [muted, setMuted] = useState(true);
  const [reelOpen, setReelOpen] = useState(false);
  const [fullTrailer, setFullTrailer] = useState(false);
  const hero = heroes.length ? heroes[slideIndex % heroes.length] : null;
  const trailerKeys = hero?.trailerKeys?.length ? hero.trailerKeys : hero?.trailerKey ? [hero.trailerKey] : [];
  const trailerKey = trailerKeys[trailerIndex % Math.max(1, trailerKeys.length)] || "";

  useEffect(() => {
    if (!heroes.length) return;
    setSlideIndex((index) => index % heroes.length);
  }, [heroes.length]);

  useEffect(() => {
    setTrailerIndex(0);
    setFullTrailer(false);
  }, [hero?.trailerKey, slideIndex]);

  useEffect(() => {
    setShowTrailer(false);
    if (!trailerKey) return;
    const timer = window.setTimeout(() => setShowTrailer(true), 2500);
    return () => window.clearTimeout(timer);
  }, [trailerKey, slideIndex]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== "https://www.youtube.com" && event.origin !== "https://www.youtube-nocookie.com") return;
      try {
        const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (data && (data.event === "onError" || data.event === "error")) {
          setTrailerIndex((index) => (index + 1) % Math.max(1, trailerKeys.length));
        }
        if (data && data.event === "onStateChange" && Number(data.info) === 0) {
          setSlideIndex((index) => (index + 1) % Math.max(1, heroes.length));
        }
      } catch {}
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [trailerKeys.length]);

  useEffect(() => {
    if (!heroes.length || paused || fullTrailer) return;
    const timer = window.setTimeout(() => {
      setSlideIndex((index) => (index + 1) % heroes.length);
    }, 15000);
    return () => window.clearTimeout(timer);
  }, [heroes.length, slideIndex, paused, fullTrailer]);

  if (isError) {
    return (
      <main className="page-main page-wrap">
        <div className="empty-state">
          <strong>{t("errorTitle")}</strong>
          {t("errorHint")}
          <div style={{ marginTop: 14 }}>
            <button type="button" className="btn btn-small" onClick={() => refetch()}>
              {t("retry")}
            </button>
          </div>
        </div>
      </main>
    );
  }

  const heroHref = hero
    ? `/${hero.type === "movie" ? "pelicula" : "serie"}/${hero.slug}?select=1`
    : "/buscar";
  const reel = heroes.length ? heroes : (data?.rows || []).flatMap((row) => row.items as TitleSummary[]).slice(0, 8);
  const seed = hero ? `${hero.type}-${hero.id}` : "featured";

  return (
    <>
      <section className="stage dark-island" aria-roledescription="carousel" aria-label="Featured">
        <div className="screen">
          <div className="pointer-events-none absolute left-0 top-28 z-[1] w-full overflow-hidden opacity-70">
            <AsciiDust />
          </div>
          <div className="screen-art" aria-hidden="true">
            {showTrailer && hero?.trailerKey ? (
              <iframe
                src={`https://www.youtube.com/embed/${encodeURIComponent(trailerKey)}?autoplay=1&mute=${muted ? 1 : 0}&controls=0&loop=1&playlist=${encodeURIComponent(trailerKey)}&playsinline=1&modestbranding=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(typeof window !== "undefined" ? window.location.origin : "")}`}
                title={`Tráiler de ${hero.title}`}
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
                referrerPolicy="origin"
                tabIndex={-1}
                style={{ position: "absolute", top: "50%", left: "50%", width: "100%", height: "56.25vw", minHeight: "100%", transform: "translate(-50%, -50%)", border: 0, pointerEvents: "none" }}
              />
            ) : (
              <div className="stage-picture">
                {hero ? (
                  <div style={{ backgroundImage: `url("${mediaUrl(hero.backdropPath, "backdrop", 500, "webp", `${hero.type}-${hero.id}-b`)}")` }}>
                    <img
                      src={mediaUrl(hero.backdropPath, "backdrop", 1280, "webp", `${hero.type}-${hero.id}-b`)}
                      alt=""
                      decoding="async"
                      data-on="true"
                    />
                  </div>
                ) : null}
              </div>
            )}
            <div className="screen-shade" />
          </div>

          <div className="screen-corner">
            <div role="group" aria-label="Slideshow" className="caps">
              <button
                type="button"
                className="cap"
                aria-label={paused ? "Play the slideshow" : "Pause the slideshow"}
                onClick={() => setPaused((value) => !value)}
              >
                <Icon name={paused ? "play" : "pause"} size={16} />
                <span className="tip" aria-hidden="true">{paused ? "Play" : "Pause"}</span>
              </button>
              <button
                type="button"
                className="cap"
                aria-label={muted ? "Unmute trailer" : "Mute trailer"}
                onClick={() => setMuted((value) => !value)}
              >
                <Icon name={muted ? "mute" : "volume"} size={16} />
                <span className="tip" aria-hidden="true">{muted ? "Unmute" : "Mute"}</span>
              </button>
              <button
                type="button"
                className="cap"
                aria-label={reelOpen ? "Hide featured titles" : "Show featured titles"}
                onClick={() => setReelOpen((value) => !value)}
              >
                <Icon name="list" size={16} />
                <span className="tip" aria-hidden="true">Titles</span>
              </button>
              <button
                type="button"
                className="cap"
                aria-label="Close preview"
                onClick={() => setShowTrailer(false)}
              >
                <Icon name="close" size={16} />
                <span className="tip" aria-hidden="true">Close</span>
              </button>
            </div>
            {heroes.length > 1 ? (
              <div className="caps">
                <button type="button" className="cap" aria-label="Previous featured" onClick={() => setSlideIndex((index) => (index - 1 + heroes.length) % heroes.length)}>
                  <Icon name="chevronLeft" size={16} />
                </button>
                <button type="button" className="cap" aria-label="Next featured" onClick={() => setSlideIndex((index) => (index + 1) % heroes.length)}>
                  <Icon name="chevronRight" size={16} />
                </button>
              </div>
            ) : null}
          </div>

          <div className="screen-floor">
            <div className="stage-copy">
              <h1>
                {hero ? (
                  hero.logoPath ? (
                    <img
                      src={mediaUrl(hero.logoPath, "logo", 500, "webp", `${seed}-logo`)}
                      alt={hero.title}
                      className="block max-h-[128px] w-auto max-w-full cursor-pointer object-contain object-left"
                      draggable={false}
                      onClick={() => setFullTrailer(true)}
                    />
                  ) : (
                    <span className="cursor-pointer" onClick={() => setFullTrailer(true)}>{hero.title}</span>
                  )
                ) : null}
              </h1>
              <svg viewBox="0 0 320 8" className="mt-3 h-2 w-[min(320px,60vw)]" aria-hidden="true">
                <path pathLength="1" d="M2 5 C 80 1, 180 8, 318 3" fill="none" stroke="rgba(255,255,255,.45)" strokeWidth="1.5" style={{ strokeDasharray: 1, strokeDashoffset: 1, animation: "heroLine 1.4s cubic-bezier(.22,1,.36,1) .25s forwards" }} />
              </svg>
              <div className="stage-more">
                <div>
                  {hero ? (
                    <>
                      <p className="facts">
                        <span className="facts-score">★ {formatRating(hero.rating)}</span>
                        <span>{hero.year}</span>
                        <span>{hero.type === "movie" ? "Movie" : "TV show"}</span>
                        <span>{(hero.genres || []).map((genre) => genre.name).slice(0, 2).join(", ")}</span>
                      </p>
                      <p className="stage-synopsis line-clamp-2">{hero.overview}</p>
                    </>
                  ) : null}
                </div>
              </div>
            </div>
            <div className="screen-actions">
              <Link href={heroHref} className="play">
                <span className="play-disc" aria-hidden="true">
                  <Icon name="play" size={18} />
                </span>
                <span className="play-words">
                  <span>Watch</span>
                </span>
              </Link>
              <div role="group" aria-label={hero?.title || "Featured"} className="caps">
                <button
                  type="button"
                  aria-pressed={hero ? watchlist.has(hero.slug) : false}
                  className="cap"
                  aria-label="Add to My list"
                  onClick={() => hero && watchlist.toggle(hero.slug)}
                >
                  <Icon name={hero && watchlist.has(hero.slug) ? "check" : "plus"} size={16} className="mark" />
                  <span className="tip" aria-hidden="true">My list</span>
                </button>
                <Link href={heroHref} className="cap" aria-label="Details">
                  <Icon name="info" size={16} />
                  <span className="tip" aria-hidden="true">Details</span>
                </Link>
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label="Scroll to next section"
            onClick={() => window.scrollTo({ top: window.innerHeight * 0.8, behavior: "smooth" })}
            className="absolute bottom-4 left-1/2 z-20 grid h-10 w-10 -translate-x-1/2 place-items-center rounded-full border border-white/15 bg-black/40 text-white/70 backdrop-blur-md transition-colors hover:bg-black/70 hover:text-white"
          >
            <span className="text-[18px] leading-none">↓</span>
          </button>
        </div>

        {(!showTrailer || reelOpen) ? (
        <div className="reel page-max page-x no-scrollbar" role="group" aria-label="Featured titles">
          {reel.map((item, index) => (
            <button
              key={`${item.type}-${item.id}`}
              type="button"
              onClick={() => setSlideIndex(heroes.length ? index % heroes.length : 0)}
              className="frame"
              aria-label={item.title}
              title={item.title}
              aria-current={index === slideIndex % Math.max(1, heroes.length) ? "true" : undefined}
            >
              <span className="frame-still">
                <img src={mediaUrl(item.backdropPath || item.posterPath, "backdrop", 500, "webp", `${item.type}-${item.id}`)} alt="" draggable={false} />
                <span className="frame-title">
                  <span>{item.title}</span>
                </span>
              </span>
              <span className="frame-line">
                {index === slideIndex % Math.max(1, heroes.length) ? <span /> : null}
              </span>
            </button>
          ))}
        </div>
        ) : null}
      </section>

      <div className="b-blocks">
        <TopTen rows={data?.rows || []} />
        {isLoading && !data
          ? Array.from({ length: 3 }).map((_, index) => (
              <Row key={index} title="Cargando…" items={[]} loading />
            ))
          : (data?.rows || []).map((row) => (
              <Row
                key={row.id}
                title={row.title}
                items={row.items as TitleSummary[]}
                loading={false}
              />
            ))}
      </div>
    </>
  );
}
