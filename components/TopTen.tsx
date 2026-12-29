"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import type { TitleSummary } from "@/lib/types";
import { imgSrcSet, mediaUrl } from "@/lib/utils";

export function TopTen({ items }: { items: TitleSummary[] }) {
  if (!items.length) return null;
  const top = items.slice(0, 10);
  const [active, setActive] = useState(Math.floor((top.length - 1) / 2));
  return (
    <section className="b-section page-max page-x w-full" aria-label="Top 10 titles this week">
      <div className="b-head">
        <h2 className="title-section">
          <span className="phrase">Top 10 <span className="text-white/35">this week</span></span>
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
        <div className="hand-turn no-scrollbar">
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
    </section>
  );
}
