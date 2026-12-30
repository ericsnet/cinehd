"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import type { TitleSummary } from "@/lib/types";
import { imgSrcSet, mediaUrl } from "@/lib/utils";
import { useWatchlist } from "@/lib/client";
import { Icon } from "./Icon";

export function TopTen({ items }: { items: TitleSummary[] }) {
  if (!items.length) return null;
  const top = items.slice(0, 10);
  const [active, setActive] = useState<number>(0);
  const watchlist = useWatchlist();
  const activeItem = top[active] || top[0] || null;
  return (
    <section className="b-section page-max page-x w-full" aria-label="Top 10 titles this week">
      <div className="b-head">
        <h2 className="title-section">
          <span className="phrase">
            Top 10{" "}
            <button type="button" className="inline-flex items-center gap-1 border-b border-white/20 pb-0.5 text-white/70">
              titles
              <span className="text-[10px]">∨</span>
            </button>{" "}
            <button type="button" className="inline-flex items-center gap-1 border-b border-white/20 pb-0.5 text-white/70">
              this week
              <span className="text-[10px]">∨</span>
            </button>
          </span>
        </h2>
        <Link className="b-more" href="/buscar">
          All charts
        </Link>
      </div>
      <div
        className="hand dark-island"
        data-deal="true"
        style={{ "--gaps": top.length - 1, "--at": 0, "--mid": (top.length - 1) / 2 } as CSSProperties}
      >
        <div className="hand-turn no-scrollbar" onMouseLeave={() => setActive(0)}>
          <div className="hand-track">
            <ol className="hand-cards">
              {top.map((item, index) => {
                const seed = `${item.type}-${item.id}`;
                const src = mediaUrl(item.posterPath, "poster", 500, "webp", seed);
                const srcSet = imgSrcSet(item.posterPath, "poster", [128, 185, 256, 342, 500], "webp", seed);
                const href = item.type === "movie" ? `/pelicula/${item.slug}` : `/serie/${item.slug}`;
                const side = index - (top.length - 1) / 2;
                return (
                  <li
                    key={`${item.type}-${item.id}`}
                    className="hand-card"
                    data-on={active === index ? "true" : undefined}
                    onMouseEnter={() => setActive(index)}
                    style={{ "--i": index, "--side": side, zIndex: active === index ? 30 : 10 - index } as CSSProperties}
                  >
                    <Link className="hand-key" href={href} aria-label={`${index + 1}. ${item.title}`}>
                      <span className="hand-lift">
                        <span className="hand-rank" aria-hidden="true">
                          {index + 1}
                        </span>
                        <span
                          className="hand-glow"
                          style={{ backgroundImage: `url("${mediaUrl(item.backdropPath || item.posterPath, "backdrop", 185, "webp", seed)}")` }}
                        />
                        <span className="poster hand-face">
                          <img
                            sizes="auto, 320px"
                            srcSet={srcSet}
                            src={src}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover"
                          />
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
      <div className={`mt-5 flex flex-wrap items-center justify-center gap-2 transition-all duration-300 ${activeItem ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-2 opacity-0"}`}>
        {activeItem ? (
          <>
            <Link href={activeItem.type === "movie" ? `/pelicula/${activeItem.slug}` : `/serie/${activeItem.slug}`} className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-5 text-[13px] font-semibold text-black transition-colors hover:bg-white/90">
              <Icon name="play" size={15} />
              Ver
            </Link>
            <button type="button" onClick={() => watchlist.toggle(activeItem.slug)} className="inline-flex h-10 items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-4 text-[13px] text-white/80 transition-colors hover:bg-white/15 hover:text-white">
              <Icon name={watchlist.has(activeItem.slug) ? "check" : "plus"} size={15} />
              {watchlist.has(activeItem.slug) ? "En mi lista" : "Añadir a la lista"}
            </button>
            <Link href={activeItem.type === "movie" ? `/pelicula/${activeItem.slug}` : `/serie/${activeItem.slug}`} className="inline-flex h-10 items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-4 text-[13px] text-white/80 transition-colors hover:bg-white/15 hover:text-white">
              <Icon name="info" size={15} />
              Detalles
            </Link>
          </>
        ) : null}
      </div>
    </section>
  );
}
