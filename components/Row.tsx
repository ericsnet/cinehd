"use client";

import { useRef, type CSSProperties } from "react";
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
    <section className="pd-row-section w-full" aria-label={title}>
      <div className="pd-row-head mb-3 flex items-center justify-between">
        <h3 className="text-[18px] font-semibold text-white/70">{title}</h3>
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
      <div ref={trackRef} className="pd-row-track catalog-track scrollbar-hide flex overflow-x-auto pb-2">
        {loading
          ? Array.from({ length: 8 }).map((_, index) => (
              <div
                key={index}
                aria-hidden="true"
                className="pd-card-slot skeleton aspect-[2/3] flex-shrink-0 rounded-lg"
              />
            ))
          : items.map((item, index) => (
              <div
                key={`${item.type}-${item.id}`}
                className="pd-card-slot pd-stagger-item flex-shrink-0"
                style={{ "--i": Math.min(index, 8) } as CSSProperties}
              >
                <TitleCard item={item} priority={index < 4} />
              </div>
            ))}
      </div>
    </section>
  );
}
