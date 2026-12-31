"use client";

import { useMemo, useRef, type CSSProperties } from "react";
import { useQueries } from "@tanstack/react-query";
import type { ProgressEntry } from "@/lib/client";
import { useLang, useProgressMap } from "@/lib/client";
import type { Title, TitleSummary } from "@/lib/types";
import { translate } from "@/lib/i18n";
import { apiUrl } from "@/lib/utils";
import { TitleCard } from "./TitleCard";
import { Icon } from "./Icon";

async function fetchTitle(slug: string): Promise<Title | null> {
  const response = await fetch(apiUrl(`/api/titles/${encodeURIComponent(slug)}`));
  if (!response.ok) return null;
  return (await response.json()) as Title;
}

function toSummary(title: Title): TitleSummary {
  return {
    id: title.id,
    tmdbId: title.tmdbId,
    slug: title.slug,
    type: title.type,
    title: title.title,
    year: title.year,
    rating: title.rating,
    overview: title.overview,
    posterPath: title.posterPath,
    backdropPath: title.backdropPath,
    logoPath: title.logoPath,
    genres: title.genres,
    runtime: title.runtime,
    certification: title.certification,
    demo: title.demo,
  };
}

export function ContinueRow() {
  const [lang] = useLang();
  const t = (key: string) => translate(lang, key);
  const progressMap = useProgressMap();
  const trackRef = useRef<HTMLDivElement>(null);
  const entries = useMemo(
    () =>
      (Object.values(progressMap) as ProgressEntry[])
        .filter((entry) => {
          if (entry.time <= 5) return false;
          if (!entry.duration || entry.duration <= 0) return true;
          return entry.time < entry.duration - 30 && entry.time / entry.duration < 0.93;
        })
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 12),
    [progressMap],
  );
  const queries = useQueries({
    queries: entries.map((entry) => ({
      queryKey: ["title", entry.titleSlug],
      queryFn: () => fetchTitle(entry.titleSlug),
    })),
  });
  const rows = entries
    .map((entry, index) => {
      const title = queries[index]?.data;
      return title ? { entry, item: toSummary(title) } : null;
    })
    .filter((row): row is { entry: ProgressEntry; item: TitleSummary } => Boolean(row));

  if (!entries.length) return null;

  const scroll = (direction: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollBy({ left: direction * Math.max(320, track.clientWidth * 0.75), behavior: "smooth" });
  };

  return (
    <section className="pd-row-section w-full" aria-label={t("continueTitle")}>
      <div className="pd-row-head mb-3 flex items-center justify-between">
        <h3 className="text-[18px] font-semibold text-white/70">{t("continueTitle")}</h3>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => scroll(-1)}
            aria-label={`Anterior en ${t("continueTitle")}`}
            className="flex h-7 w-7 items-center justify-center rounded-md bg-white/[0.06] text-white/40 transition-colors hover:bg-white/10 hover:text-white/70"
          >
            <Icon name="chevronLeft" size={14} />
          </button>
          <button
            type="button"
            onClick={() => scroll(1)}
            aria-label={`Siguiente en ${t("continueTitle")}`}
            className="flex h-7 w-7 items-center justify-center rounded-md bg-white/[0.06] text-white/40 transition-colors hover:bg-white/10 hover:text-white/70"
          >
            <Icon name="chevronRight" size={14} />
          </button>
        </div>
      </div>
      <div ref={trackRef} className="pd-row-track catalog-track scrollbar-hide flex overflow-x-auto pb-2">
        {rows.length === 0
          ? Array.from({ length: Math.min(entries.length, 6) }).map((_, index) => (
              <div
                key={index}
                aria-hidden="true"
                className="pd-card-slot skeleton aspect-[2/3] flex-shrink-0 rounded-lg"
              />
            ))
          : rows.map(({ entry, item }, index) => {
              const pct =
                entry.duration > 0 ? Math.min(100, Math.round((entry.time / entry.duration) * 100)) : 0;
              return (
                <div
                  key={entry.titleSlug}
                  className="pd-card-slot pd-stagger-item flex-shrink-0"
                  style={{ "--i": Math.min(index, 8) } as CSSProperties}
                >
                  <TitleCard item={item} priority={index < 4} />
                  <div className="progress-line" style={{ marginTop: 7 }}>
                    <i style={{ transform: `scaleX(${pct / 100})` }} />
                  </div>
                </div>
              );
            })}
      </div>
    </section>
  );
}
