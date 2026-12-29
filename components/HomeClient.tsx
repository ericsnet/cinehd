"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { HomePayload, TitleSummary } from "@/lib/types";
import { apiUrl, formatRating, formatRuntime, mediaUrl } from "@/lib/utils";
import { useLang, useWatchlist } from "@/lib/client";
import { translate } from "@/lib/i18n";
import { Row } from "./Row";
import { Icon } from "./Icon";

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

  const hero = data?.hero || null;
  const heroHref = hero
    ? `/${hero.type === "movie" ? "pelicula" : "serie"}/${hero.slug}?select=1`
    : "/buscar";

  return (
    <>
      <section
        className="group/hero relative flex h-[75vh] min-h-[520px] items-end overflow-x-clip select-none"
        aria-label="Destacado"
      >
        <div className="pointer-events-none absolute inset-x-0 top-0" style={{ height: "calc(100% + 125px)" }}>
          <div className="absolute inset-0 overflow-hidden" style={{ opacity: 0.55 }}>
            {hero ? (
              <img
                src={mediaUrl(hero.backdropPath, "backdrop", 1280, "webp", `${hero.type}-${hero.id}-b`)}
                alt=""
                width={1920}
                height={1080}
                loading="eager"
                fetchPriority="high"
                decoding="async"
                draggable={false}
                className="hero-layer hero-art absolute inset-0 h-full w-full object-cover"
              />
            ) : null}
          </div>
          <div
            className="absolute inset-0"
            style={{ background: "linear-gradient(90deg, rgba(0,0,0,0.7) 0%, rgba(0,0,0,0.35) 38%, transparent 65%)" }}
          />
        </div>

        <div className="relative z-[1] mx-auto w-full max-w-[1200px] px-4 pb-14 sm:px-6 lg:px-8">
          {hero ? (
            <>
              <span className="text-[11px] uppercase tracking-[0.15em] text-white/25">
                {hero.type === "movie" ? "Película" : "Serie"}
              </span>
              <h2 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">
                {hero.title}
              </h2>
              <div className="mt-3.5 flex items-center gap-2.5 text-[13px] text-white/60">
                <span>{hero.year}</span>
                <span className="text-white/15">·</span>
                <span>{hero.type === "movie" ? "Película" : "Serie"}</span>
                {hero.runtime ? (
                  <>
                    <span className="text-white/15">·</span>
                    <span>{formatRuntime(hero.runtime)}</span>
                  </>
                ) : null}
                <span className="text-white/15">·</span>
                <span className="flex items-center gap-1 text-amber-400/80">
                  ★ {formatRating(hero.rating)}
                </span>
              </div>
              <p className="mt-4 max-w-lg text-[13.5px] leading-relaxed text-white/65 line-clamp-3">
                {hero.overview}
              </p>
              <div className="mt-6 flex gap-2.5">
                <Link
                  href={heroHref}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-3.5 text-[13px] font-medium text-black transition-colors hover:bg-white/90"
                >
                  <Icon name="play" size={14} />
                  Detalles
                </Link>
                <button
                  type="button"
                  onClick={() => watchlist.toggle(hero.slug)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/10 px-3.5 text-[13px] font-medium text-white/80 transition-colors hover:bg-white/15"
                >
                  <Icon name={watchlist.has(hero.slug) ? "check" : "plus"} size={14} />
                  {watchlist.has(hero.slug) ? "Guardado" : "Guardar"}
                </button>
              </div>
            </>
          ) : isLoading ? (
            <div aria-hidden="true">
              <div className="skeleton skeleton-line" style={{ width: 120, height: 14 }} />
              <div className="skeleton skeleton-line" style={{ width: "min(520px, 64vw)", height: 40, marginTop: 18 }} />
              <div className="skeleton skeleton-line" style={{ width: "min(460px, 58vw)", height: 14, marginTop: 18 }} />
            </div>
          ) : null}
        </div>
      </section>

      <main className="mx-auto w-full max-w-[1200px] px-0 pb-20 pt-6">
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
      </main>
    </>
  );
}
