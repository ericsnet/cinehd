"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { TransitionLink } from "./TransitionLink";
import type { HomeRow, TitleSummary } from "@/lib/types";
import { formatRating, imgSrcSet, mediaUrl } from "@/lib/utils";
import { useWatchlist } from "@/lib/client";
import { Icon } from "./Icon";
import { RatingStar } from "./RatingStar";
import { Select } from "./Select";

const TYPE_OPTIONS = [
  { value: "all", label: "titles" },
  { value: "movie", label: "movies" },
  { value: "tv", label: "series" },
];

const RANGE_OPTIONS = [
  { value: "week", label: "this week" },
  { value: "month", label: "this month" },
  { value: "all", label: "all time" },
];

export function TopTen({ rows }: { rows: HomeRow[] }) {
  const [typeFilter, setTypeFilter] = useState<"all" | "movie" | "tv">("all");
  const [range, setRange] = useState<"week" | "month" | "all">("week");
  const [active, setActive] = useState(0);
  const [actionLeft, setActionLeft] = useState(0);
  const sectionRef = useRef<HTMLElement | null>(null);
  const watchlist = useWatchlist();

  const source =
    range === "week"
      ? rows.find((row) => row.id === "trending")?.items || []
      : range === "month"
        ? rows.find((row) => row.id === "popular")?.items || []
        : rows.find((row) => row.id === "top_rated")?.items || [];
  const top = source
    .filter((item) => typeFilter === "all" || item.type === typeFilter)
    .slice(0, 10);

  useEffect(() => {
    if (active >= top.length) setActive(0);
  }, [active, top.length]);

  useEffect(() => {
    const section = sectionRef.current;
    const card = section?.querySelector('.hand-card[data-on="true"]') as HTMLElement | null;
    if (!section || !card) return;
    setActionLeft(card.getBoundingClientRect().left - section.getBoundingClientRect().left);
  }, [active, typeFilter, range, top.length]);

  if (!top.length) return null;
  const activeItem = top[active] || top[0];
  const href = (item: TitleSummary) => (item.type === "movie" ? `/pelicula/${item.slug}` : `/serie/${item.slug}`);

  return (
    <section ref={sectionRef} className="b-section page-max page-x w-full" aria-label="Top 10">
      <div className="b-head top10-head">
        <h2 className="title-section">
          <span className="phrase inline-flex flex-wrap items-center gap-2">
            Top 10
            <Select
              variant="inline"
              ariaLabel="Tipo de contenido"
              value={typeFilter}
              onChange={(value) => setTypeFilter(value as "all" | "movie" | "tv")}
              options={TYPE_OPTIONS}
              className="top10-select"
            />
            <Select
              variant="inline"
              ariaLabel="Periodo"
              value={range}
              onChange={(value) => setRange(value as "week" | "month" | "all")}
              options={RANGE_OPTIONS}
              className="top10-select"
            />
          </span>
        </h2>
        <TransitionLink className="b-more" href="/buscar">All charts</TransitionLink>
      </div>

      <div className="hand dark-island" data-deal="true" style={{ "--gaps": top.length - 1, "--at": 0, "--mid": (top.length - 1) / 2 } as CSSProperties}>
        <div className="hand-turn no-scrollbar">
          <div className="hand-track">
            <ol className="hand-cards">
              {top.map((item, index) => {
                const seed = `${item.type}-${item.id}`;
                const src = mediaUrl(item.posterPath, "poster", 500, "webp", seed);
                const srcSet = imgSrcSet(item.posterPath, "poster", [128, 185, 256, 342, 500], "webp", seed);
                const side = index - (top.length - 1) / 2;
                return (
                  <li key={`${item.type}-${item.id}`} className="hand-card" data-on={active === index ? "true" : undefined} onMouseEnter={() => setActive(index)} style={{ "--i": index, "--side": side, zIndex: active === index ? 30 : 10 - index } as CSSProperties}>
                    <TransitionLink className="hand-key" posterSlug={item.slug} href={href(item)} aria-label={`${index + 1}. ${item.title}`}>
                      <span className="hand-lift">
                        <span className="hand-rank" aria-hidden="true">{index + 1}</span>
                        <span className="hand-glow" style={{ backgroundImage: `url("${mediaUrl(item.backdropPath || item.posterPath, "backdrop", 185, "webp", seed)}")` }} />
                        <span className="poster hand-face">
                          <img sizes="(max-width: 899px) 48vw, 18vw" srcSet={srcSet} src={src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                        </span>
                      </span>
                    </TransitionLink>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>

      <div
        className="top10-actions mt-4 max-w-[720px] text-left"
        style={{ transform: `translateX(${actionLeft}px)` }}
      >
        <h3 key={activeItem.slug} className="pd-title-swap truncate text-[clamp(34px,3.4vw,48px)] font-black uppercase leading-none tracking-[-0.03em] text-white">
          {activeItem.title}
        </h3>
        <p key={`${activeItem.slug}-meta`} className="pd-title-swap mt-2.5 flex flex-wrap items-center gap-3 text-[15px] text-white/60">
          <span className="rating"><RatingStar size={15} /> {formatRating(activeItem.rating)}</span>
          <span>{activeItem.year}</span>
          <span>{activeItem.type === "movie" ? "Movie" : "TV show"}</span>
          <span className="text-white/40">{activeItem.genres?.[0]?.name || ""}</span>
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-4">
          <TransitionLink href={href(activeItem)} posterSlug={activeItem.slug} className="inline-flex h-12 items-center gap-3 rounded-full bg-white pl-1.5 pr-5 text-[15px] font-semibold text-black transition-transform duration-200 hover:scale-[1.02]">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-black text-white">
              <Icon name="play" size={14} />
            </span>
            Watch
          </TransitionLink>
          <div className="inline-flex h-12 items-center gap-1 rounded-full border border-white/10 bg-white/[0.08] px-1.5">
            <button type="button" onClick={() => watchlist.toggle(activeItem.slug)} className="grid h-9 w-9 place-items-center rounded-full text-white/75 transition-colors hover:bg-white/15 hover:text-white" aria-label="Añadir a la lista">
              <Icon key={watchlist.has(activeItem.slug) ? "check" : "plus"} name={watchlist.has(activeItem.slug) ? "check" : "plus"} size={18} className="pd-icon-swap" />
            </button>
            <TransitionLink href={href(activeItem)} posterSlug={activeItem.slug} className="grid h-9 w-9 place-items-center rounded-full text-white/75 transition-colors hover:bg-white/15 hover:text-white" aria-label="Detalles">
              <Icon name="info" size={18} />
            </TransitionLink>
          </div>
        </div>
      </div>
    </section>
  );
}
