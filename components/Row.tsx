"use client";

import { useRef } from "react";
import type { TitleSummary } from "@/lib/types";
import { TitleCard } from "./TitleCard";
import { Icon } from "./Icon";

export function Row({
  title,
  items,
  loading = false,
}: {
  title: string;
  items: TitleSummary[];
  loading?: boolean;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const scroll = (direction: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollBy({ left: direction * Math.max(320, track.clientWidth * 0.8), behavior: "smooth" });
  };
  return (
    <section className="row-block" aria-label={title}>
      <div className="row-head">
        <h2 className="row-title">{title}</h2>
      </div>
      <div className="row-scroller">
        <button
          type="button"
          className="row-arrow prev"
          onClick={() => scroll(-1)}
          aria-label={`Anterior en ${title}`}
        >
          <Icon name="chevronLeft" size={17} />
        </button>
        <div className="row-track" ref={trackRef}>
          {loading
            ? Array.from({ length: 8 }).map((_, index) => (
                <div className="skeleton-card" key={index} aria-hidden="true">
                  <div className="skeleton skeleton-poster" />
                  <div className="skeleton skeleton-line" style={{ width: "82%" }} />
                  <div className="skeleton skeleton-line" style={{ width: "48%" }} />
                </div>
              ))
            : items.map((item, index) => (
                <TitleCard key={`${item.type}-${item.id}`} item={item} priority={index < 3} />
              ))}
        </div>
        <button
          type="button"
          className="row-arrow next"
          onClick={() => scroll(1)}
          aria-label={`Siguiente en ${title}`}
        >
          <Icon name="chevronRight" size={17} />
        </button>
      </div>
    </section>
  );
}
