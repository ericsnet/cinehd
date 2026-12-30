"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import type { HomeRow, TitleSummary } from "@/lib/types";
import { imgSrcSet, mediaUrl } from "@/lib/utils";
import { useWatchlist } from "@/lib/client";
import { Icon } from "./Icon";

export function TopTen({ rows }: { rows: HomeRow[] }) {
  const [typeFilter, setTypeFilter] = useState<"all" | "movie" | "tv">("all");
  const [range, setRange] = useState<"week" | "month" | "all">("week");
  const [active, setActive] = useState(0);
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

  if (!top.length) return null;
  const activeItem = top[active] || top[0];
  const href = (item: TitleSummary) => (item.type === "movie" ? `/pelicula/${item.slug}` : `/serie/${item.slug}`);

  return (
    <section className="b-section page-max page-x w-full" aria-label="Top 10">
      <div className="b-head">
        <h2 className="title-section">
          <span className="phrase inline-flex flex-wrap items-center gap-2">
            Top 10
            <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as "all" | "movie" | "tv")} className="border-b border-white/25 bg-transparent text-[13px] font-medium text-white/70 outline-none">
              <option value="all" className="bg-black">titles</option>
              <option value="movie" className="bg-black">movies</option>
              <option value="tv" className="bg-black">series</option>
            </select>
            <select value={range} onChange={(event) => setRange(event.target.value as "week" | "month" | "all")} className="border-b border-white/25 bg-transparent text-[13px] font-medium text-white/70 outline-none">
              <option value="week" className="bg-black">this week</option>
              <option value="month" className="bg-black">this month</option>
              <option value="all" className="bg-black">all time</option>
            </select>
          </span>
        </h2>
        <Link className="b-more" href="/buscar">All charts</Link>
      </div>

      <div className="hand dark-island" data-deal="true" style={{ "--gaps": top.length - 1, "--at": 0, "--mid": (top.length - 1) / 2 } as CSSProperties}>
        <div className="hand-turn no-scrollbar" onMouseLeave={() => setActive(0)}>
          <div className="hand-track">
            <ol className="hand-cards">
              {top.map((item, index) => {
                const seed = `${item.type}-${item.id}`;
                const src = mediaUrl(item.posterPath, "poster", 500, "webp", seed);
                const srcSet = imgSrcSet(item.posterPath, "poster", [128, 185, 256, 342, 500], "webp", seed);
                const side = index - (top.length - 1) / 2;
                return (
                  <li key={`${item.type}-${item.id}`} className="hand-card" data-on={active === index ? "true" : undefined} onMouseEnter={() => setActive(index)} style={{ "--i": index, "--side": side, zIndex: active === index ? 30 : 10 - index } as CSSProperties}>
                    <Link className="hand-key" href={href(item)} aria-label={`${index + 1}. ${item.title}`}>
                      <span className="hand-lift">
                        <span className="hand-rank" aria-hidden="true">{index + 1}</span>
                        <span className="hand-glow" style={{ backgroundImage: `url("${mediaUrl(item.backdropPath || item.posterPath, "backdrop", 185, "webp", seed)}")` }} />
                        <span className="poster hand-face">
                          <img sizes="auto, 320px" srcSet={srcSet} src={src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>

      <div
        className="top10-actions mt-4 flex flex-wrap items-center justify-center gap-2 transition-all duration-300"
        style={{ "--active": active, "--mid": (top.length - 1) / 2 } as CSSProperties}
      >
        <Link href={href(activeItem)} className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-5 text-[13px] font-semibold text-black transition-colors hover:bg-white/90">
          <Icon name="play" size={15} />
          Ver
        </Link>
        <button type="button" onClick={() => watchlist.toggle(activeItem.slug)} className="inline-flex h-10 items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-4 text-[13px] text-white/80 transition-colors hover:bg-white/15 hover:text-white">
          <Icon name={watchlist.has(activeItem.slug) ? "check" : "plus"} size={15} />
          {watchlist.has(activeItem.slug) ? "En mi lista" : "Añadir a la lista"}
        </button>
        <Link href={href(activeItem)} className="inline-flex h-10 items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-4 text-[13px] text-white/80 transition-colors hover:bg-white/15 hover:text-white">
          <Icon name="info" size={15} />
          Detalles
        </Link>
      </div>
    </section>
  );
}
