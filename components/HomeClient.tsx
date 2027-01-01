"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { HomePayload, TitleSummary } from "@/lib/types";
import { apiUrl, formatRating, formatRuntime, mediaUrl } from "@/lib/utils";
import { useLang, useWatchlist } from "@/lib/client";
import { translate } from "@/lib/i18n";
import { Row } from "./Row";
import { TopTen } from "./TopTen";
import { ContinueRow } from "./ContinueRow";
import { Icon } from "./Icon";
import { RatingStar } from "./RatingStar";
import { AsciiDust } from "./AsciiDust";
import { TransitionLink } from "./TransitionLink";
import { preloadImage } from "@/lib/motion";
import { trailerEmbedUrl, type TrailerSource } from "@/lib/trailersShared";

interface HeroScene {
  key: string;
  hero: TitleSummary;
  trailer: TrailerSource | null;
  muted: boolean;
  trailerVisible: boolean;
}

function HeroLayer({
  scene,
  phase,
  onReady,
}: {
  scene: HeroScene;
  phase: "in" | "out" | "trailer" | "out-trailer";
  onReady?: () => void;
}) {
  const hero = scene.hero;
  const seed = `${hero.type}-${hero.id}`;
  if (phase === "trailer" || phase === "out-trailer") {
    if (!scene.trailer) return null;
    return (
      <div className={`pd-hero-layer ${phase === "trailer" ? "is-trailer" : "is-out-trailer"}`}>
        <iframe
          key={`${scene.trailer.provider}-${scene.trailer.id}`}
          src={trailerEmbedUrl(scene.trailer, { mode: "background", muted: scene.muted })}
          title={`Tráiler de ${hero.title}`}
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="origin"
          tabIndex={-1}
          onLoad={onReady}
          style={{ position: "absolute", top: "50%", left: "50%", width: "100%", height: "56.25vw", minHeight: "100%", transform: "translate(-50%, -50%)", border: 0, pointerEvents: "none" }}
        />
      </div>
    );
  }
  return (
    <div className={`pd-hero-layer ${phase === "in" ? "is-in" : "is-out"}`}>
      <div className="stage-picture">
        <div style={{ backgroundImage: `url("${mediaUrl(hero.backdropPath, "backdrop", 500, "webp", `${hero.type}-${hero.id}-b`)}")` }}>
          <img
            src={mediaUrl(hero.backdropPath, "backdrop", 1280, "webp", `${hero.type}-${hero.id}-b`)}
            alt=""
            decoding="async"
            data-on="true"
          />
        </div>
      </div>
    </div>
  );
}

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
  const [trailerHeroKey, setTrailerHeroKey] = useState("");
  const [outgoingScene, setOutgoingScene] = useState<HeroScene | null>(null);
  const sceneRef = useRef<HeroScene | null>(null);
  const outTimerRef = useRef<number>(0);
  const hero = heroes.length ? heroes[slideIndex % heroes.length] : null;
  const sceneKey = hero ? `${hero.type}-${hero.id}` : "";
  const heroSlug = hero?.slug || "";
  const trailerQuery = useQuery<{ trailers: TrailerSource[] }>({
    queryKey: ["trailer", heroSlug],
    queryFn: async () => {
      const response = await fetch(apiUrl(`/api/trailer/${encodeURIComponent(heroSlug)}`), {
        cache: "no-store",
      });
      if (!response.ok) return { trailers: [] };
      return (await response.json()) as { trailers: TrailerSource[] };
    },
    enabled: Boolean(heroSlug),
    staleTime: 10 * 60 * 1000,
  });
  const trailerList = useMemo<TrailerSource[]>(() => {
    if (!hero) return [];
    if (trailerQuery.data) {
      if (trailerQuery.data.trailers.length) return trailerQuery.data.trailers;
      const keys = hero.trailerKeys?.length
        ? hero.trailerKeys
        : hero.trailerKey
          ? [hero.trailerKey]
          : [];
      return keys.map((id) => ({ provider: "youtube" as const, id }));
    }
    return [];
  }, [hero, trailerQuery.data]);
  const trailer = trailerList[trailerIndex % Math.max(1, trailerList.length)] || null;
  const trailerVisible = showTrailer && trailerHeroKey === sceneKey && Boolean(trailer);

  useEffect(() => {
    if (!heroes.length) return;
    setSlideIndex((index) => index % heroes.length);
  }, [heroes.length]);

  useEffect(() => {
    setTrailerIndex(0);
    setFullTrailer(false);
  }, [hero?.slug, slideIndex]);

  useEffect(() => {
    setShowTrailer(false);
    setTrailerHeroKey("");
    if (!trailer) return;
    const timer = window.setTimeout(() => {
      setTrailerHeroKey(sceneKey);
      setShowTrailer(true);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [trailer?.provider, trailer?.id, slideIndex, sceneKey]);

  useEffect(() => {
    if (!heroes.length) return;
    const next = heroes[(slideIndex + 1) % heroes.length];
    if (!next) return;
    preloadImage(mediaUrl(next.backdropPath, "backdrop", 1280, "webp", `${next.type}-${next.id}-b`));
    if (next.logoPath) preloadImage(mediaUrl(next.logoPath, "logo", 500, "webp", `${next.type}-${next.id}-logo`));
  }, [heroes, slideIndex]);

  const liveScene: HeroScene | null = hero
    ? { key: sceneKey, hero, trailer, muted, trailerVisible }
    : null;

  useEffect(() => {
    const previous = sceneRef.current;
    if (previous && liveScene && previous.key !== liveScene.key) {
      setOutgoingScene(previous);
      window.clearTimeout(outTimerRef.current);
      outTimerRef.current = window.setTimeout(() => setOutgoingScene(null), 820);
    }
    sceneRef.current = liveScene;
  });

  useEffect(() => () => window.clearTimeout(outTimerRef.current), []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== "https://www.youtube.com" && event.origin !== "https://www.youtube-nocookie.com") return;
      try {
        const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (data && (data.event === "onError" || data.event === "error")) {
          setTrailerIndex((index) => (index + 1) % Math.max(1, trailerList.length));
        }
        if (data && data.event === "onStateChange" && Number(data.info) === 0) {
          setSlideIndex((index) => (index + 1) % Math.max(1, heroes.length));
        }
      } catch {}
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [trailerList.length]);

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
  const heroDetailHref = hero
    ? `/${hero.type === "movie" ? "pelicula" : "serie"}/${hero.slug}`
    : "/buscar";
  const reel = heroes.length ? heroes : (data?.rows || []).flatMap((row) => row.items as TitleSummary[]).slice(0, 8);
  const seed = hero ? `${hero.type}-${hero.id}` : "featured";
  const categories = useMemo(() => {
    const counts = new Map<number, { id: number; name: string; count: number }>();
    const all = [...heroes, ...(data?.rows || []).flatMap((row) => row.items as TitleSummary[])];
    for (const item of all) {
      for (const genre of item.genres || []) {
        const current = counts.get(genre.id);
        if (current) current.count += 1;
        else counts.set(genre.id, { id: genre.id, name: genre.name, count: 1 });
      }
    }
    return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 24);
  }, [heroes, data]);

  return (
    <>
      <section className="stage dark-island" aria-roledescription="carousel" aria-label="Featured">
        <div className="screen">
          <div className="pointer-events-none absolute left-0 top-28 z-[1] w-full overflow-hidden opacity-70">
            <AsciiDust />
          </div>
          <div className="screen-art" aria-hidden="true">
            {hero && liveScene ? (
              <HeroLayer
                key={`in-${sceneKey}`}
                scene={{ ...liveScene, trailerVisible: false }}
                phase="in"
              />
            ) : null}
            {outgoingScene ? (
              outgoingScene.trailerVisible && outgoingScene.trailer ? (
                <HeroLayer
                  key={`out-trailer-${outgoingScene.key}`}
                  scene={outgoingScene}
                  phase="out-trailer"
                />
              ) : (
                <HeroLayer
                  key={`out-${outgoingScene.key}`}
                  scene={outgoingScene}
                  phase="out"
                />
              )
            ) : null}
            {hero && trailerVisible && trailer ? (
              <HeroLayer
                key={`trailer-${sceneKey}-${trailer.provider}-${trailer.id}`}
                scene={{ ...liveScene!, trailer, muted, trailerVisible: true }}
                phase="trailer"
              />
            ) : null}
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
                <Icon key={paused ? "play" : "pause"} name={paused ? "play" : "pause"} size={16} className="pd-icon-swap" />
                <span className="tip" aria-hidden="true">{paused ? "Play" : "Pause"}</span>
              </button>
              <button
                type="button"
                className="cap"
                aria-label={muted ? "Unmute trailer" : "Mute trailer"}
                onClick={() => setMuted((value) => !value)}
              >
                <Icon key={muted ? "mute" : "volume"} name={muted ? "mute" : "volume"} size={16} className="pd-icon-swap" />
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
                onClick={() => {
                  setShowTrailer(false);
                  setTrailerHeroKey("");
                }}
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
            <div className="stage-copy" key={sceneKey}>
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
                      <div className="facts">
                        <span className="facts-score"><RatingStar size={14} /> {formatRating(hero.rating)}</span>
                        <span>{hero.year}</span>
                        <span>{hero.type === "movie" ? "Movie" : "TV show"}</span>
                        {(hero.genres || []).slice(0, 3).map((genre) => (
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
                <Link href={heroDetailHref} className="cap" aria-label="Details">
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

        {(!trailerVisible || reelOpen) ? (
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
        <ContinueRow />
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
        {categories.length > 0 ? (
          <section className="pd-categories b-section page-max page-x w-full" aria-labelledby="pd-categories-title">
            <div className="b-head">
              <h2 className="title-section" id="pd-categories-title">
                {t("exploreCategories")}
              </h2>
            </div>
            <nav className="pd-category-list" aria-label={t("categories")}>
              {categories.map((genre) => (
                <TransitionLink
                  key={genre.id}
                  href={`/genero/${genre.id}`}
                  className="pd-genre-chip"
                >
                  {genre.name}
                </TransitionLink>
              ))}
            </nav>
          </section>
        ) : null}
      </div>
    </>
  );
}
