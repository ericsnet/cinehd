"use client";

import { TransitionLink } from "./TransitionLink";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { TitleSummary } from "@/lib/types";
import { formatRating, imgSrcSet, mediaUrl } from "@/lib/utils";
import { Icon } from "./Icon";
import { RatingStar } from "./RatingStar";

const POSTER_WIDTHS = [240, 400, 600, 800];

export function TitleCard({ item, priority = false }: { item: TitleSummary; priority?: boolean }) {
  const href = item.type === "movie" ? `/pelicula/${item.slug}` : `/serie/${item.slug}`;
  const seed = `${item.type}-${item.id}`;
  const src = mediaUrl(item.posterPath, "poster", 400, "webp", seed);
  const srcSet = imgSrcSet(item.posterPath, "poster", POSTER_WIDTHS, "webp", seed);
  const [preview, setPreview] = useState<{ left: number; top: number; exiting: boolean } | null>(null);
  const openTimer = useRef<number | null>(null);
  const closeTimer = useRef<number | null>(null);

  const clearTimers = () => {
    if (openTimer.current) window.clearTimeout(openTimer.current);
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    openTimer.current = null;
    closeTimer.current = null;
  };

  const openPreview = (el: HTMLElement) => {
    clearTimers();
    if (preview) {
      setPreview((current) => (current ? { ...current, exiting: false } : current));
      return;
    }
    openTimer.current = window.setTimeout(() => {
      const rect = el.getBoundingClientRect();
      const width = 360;
      setPreview({
        left: Math.max(12, Math.min(window.innerWidth - width - 12, rect.left - 24)),
        top: Math.max(84, rect.top - 310),
        exiting: false,
      });
    }, 950);
  };

  const scheduleClose = () => {
    clearTimers();
    setPreview((current) => (current ? { ...current, exiting: true } : current));
    closeTimer.current = window.setTimeout(() => setPreview(null), 190);
  };

  return (
    <>
      <article className="group" onMouseEnter={(event) => openPreview(event.currentTarget)} onMouseLeave={scheduleClose}>
        <TransitionLink href={href} posterSlug={item.slug} aria-label={`${item.title} (${item.year})`} className="pd-titlecard-poster relative block aspect-[2/3] w-full overflow-hidden rounded-lg bg-white/[0.04]">
          <img src={src} srcSet={srcSet} sizes="(max-width: 640px) 48vw, (max-width: 1024px) 30vw, 15vw" alt={`Póster de ${item.title}`} width={400} height={600} loading={priority ? "eager" : "lazy"} decoding="async" className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
          <span className="absolute left-1.5 top-1.5 z-20 rounded bg-black/50 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-white/70 backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-0">{item.type === "movie" ? "Película" : "Serie"}</span>
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-100 transition-opacity duration-200 md:opacity-0 md:group-hover:opacity-100" />
        </TransitionLink>
        <div className="mt-2 min-w-0">
          <h3 className="truncate text-[18px] font-semibold leading-snug text-white">{item.title}</h3>
          <p className="mt-1.5 truncate text-[15px] text-white/55">{item.type === "movie" ? "Movie" : "TV show"} · {item.year} · <span className="rating"><RatingStar size={13} /> {formatRating(item.rating)}</span></p>
        </div>
      </article>
      {preview && typeof document !== "undefined" ? createPortal(
        <div
          className={`pd-card-preview fixed z-[150] hidden w-[360px] overflow-hidden rounded-2xl border border-white/10 bg-[#0b0b0d] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)] md:block${preview.exiting ? " is-exiting" : ""}`}
          style={{ left: preview.left, top: preview.top }}
          onMouseEnter={() => {
            clearTimers();
            setPreview((current) => (current ? { ...current, exiting: false } : current));
          }}
          onMouseLeave={scheduleClose}
        >
          <div className="relative aspect-video overflow-hidden">
            <img src={mediaUrl(item.backdropPath || item.posterPath, "backdrop", 800, "webp", seed)} alt="" className="h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0b0b0d] via-black/10 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-3">
              {item.logoPath ? (
                <img src={mediaUrl(item.logoPath, "logo", 400, "webp", `${seed}-logo`)} alt={item.title} className="max-h-12 max-w-[70%] object-contain object-left" />
              ) : (
                <h3 className="text-2xl font-bold text-white">{item.title}</h3>
              )}
            </div>
          </div>
          <div className="p-3">
            <div className="flex flex-wrap items-center gap-2 text-[14px] text-white/60">
              <span className="rating"><RatingStar size={14} /> {formatRating(item.rating)}</span>
              <span>{item.year}</span>
              <span>{item.type === "movie" ? "Movie" : "TV show"}</span>
            </div>
            {(item.genres || []).length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(item.genres || []).map((genre) => (
                  <TransitionLink
                    key={genre.id}
                    href={`/genero/${genre.id}`}
                    className="pd-genre-chip pd-genre-chip-xs"
                  >
                    {genre.name}
                  </TransitionLink>
                ))}
              </div>
            ) : null}
            <p className="mt-2 line-clamp-3 text-[14.5px] leading-relaxed text-white/60">{item.overview}</p>
            <div className="mt-3 flex items-center gap-2">
              <TransitionLink href={href} posterSlug={item.slug} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-[14px] font-semibold text-black hover:bg-white/90"><Icon name="play" size={14} />Ver</TransitionLink>
              <TransitionLink href={href} posterSlug={item.slug} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3.5 text-[14px] text-white/80 hover:bg-white/15"><Icon name="info" size={14} />Detalles</TransitionLink>
            </div>
          </div>
        </div>, document.body) : null}
    </>
  );
}
