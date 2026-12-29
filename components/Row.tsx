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
    track.scrollBy({ left: direction * Math.max(320, track.clientWidth * 0.75), behavior: "smooth" });
  };
  return (
    <section className="mx-auto max-w-[1200px]" aria-label={title}>
      <div className="mb-3 flex items-center justify-between px-4">
        <h3 className="text-[15px] font-semibold text-white/70">{title}</h3>
        <div className="flex items-center gap-2">
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => scroll(-1)}
              aria-label={`Anterior en ${title}`}
              className="flex h-7 w-7 items-center justify-center rounded-md bg-white/[0.06] text-white/40 transition-colors hover:bg-white/10 hover:text-white/70"
            >
              <Icon name="chevronLeft" size={14} />
            </button>
            <button
              type="button"
              onClick={() => scroll(1)}
              aria-label={`Siguiente en ${title}`}
              className="flex h-7 w-7 items-center justify-center rounded-md bg-white/[0.06] text-white/40 transition-colors hover:bg-white/10 hover:text-white/70"
            >
              <Icon name="chevronRight" size={14} />
            </button>
          </div>
        </div>
      </div>
      <div ref={trackRef} className="catalog-track scrollbar-hide flex gap-3 overflow-x-auto px-4 pb-2">
        {loading
          ? Array.from({ length: 8 }).map((_, index) => (
              <div
                key={index}
                aria-hidden="true"
                className="aspect-[2/3] w-[140px] flex-shrink-0 animate-pulse rounded-lg bg-white/[0.04]"
              />
            ))
          : items.map((item, index) => (
              <div key={`${item.type}-${item.id}`} className="w-[140px] flex-shrink-0 sm:w-[150px]">
                <TitleCard item={item} priority={index < 4} />
              </div>
            ))}
      </div>
    </section>
  );
}
