"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import type { HomePayload, TitleSummary } from "@/lib/types";
import { apiUrl, formatRating, formatRuntime, mediaUrl } from "@/lib/utils";
import { useLang, useWatchlist } from "@/lib/client";
import { translate } from "@/lib/i18n";
import { Row } from "./Row";
import { Icon } from "./Icon";

const HeroCanvas = dynamic(() => import("./HeroCanvas").then((mod) => mod.HeroCanvas), {
  ssr: false,
});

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
      <section className="hero" aria-label="Destacado">
        <div className="hero-backdrop">
          {hero && (
            <img
              src={mediaUrl(hero.backdropPath, "backdrop", 1200, "webp", `${hero.type}-${hero.id}-b`)}
              alt=""
              width={1920}
              height={1080}
              loading="eager"
              fetchPriority="high"
              decoding="async"
            />
          )}
        </div>
        <HeroCanvas />
        <div className="hero-content">
          {hero ? (
            <>
              <p className="kicker">
                Destacado · {hero.type === "movie" ? t("movies") : t("series")}
              </p>
              <h1 className="hero-title">{hero.title}</h1>
              <p className="hero-overview">{hero.overview}</p>
              <div className="hero-meta">
                <span>{hero.year}</span>
                {hero.runtime ? <span>{formatRuntime(hero.runtime)}</span> : null}
                <span>★ {formatRating(hero.rating)}</span>
                {(hero.genres || []).slice(0, 2).map((genre) => (
                  <span key={genre.id}>{genre.name}</span>
                ))}
              </div>
              <div className="hero-actions">
                <Link href={heroHref} className="btn btn-primary">
                  <Icon name="play" size={16} />
                  {t("viewDetail")}
                </Link>
                <button
                  type="button"
                  className="btn"
                  onClick={() => watchlist.toggle(hero.slug)}
                >
                  <Icon name={watchlist.has(hero.slug) ? "check" : "plus"} size={16} />
                  {watchlist.has(hero.slug) ? "Guardado" : "Guardar"}
                </button>
              </div>
            </>
          ) : isLoading ? (
            <div aria-hidden="true">
              <div className="skeleton skeleton-line" style={{ width: 120, height: 14 }} />
              <div
                className="skeleton skeleton-line"
                style={{ width: "min(620px, 72vw)", height: 64, marginTop: 18 }}
              />
              <div
                className="skeleton skeleton-line"
                style={{ width: "min(520px, 64vw)", height: 14, marginTop: 18 }}
              />
            </div>
          ) : null}
        </div>
      </section>

      <main className="page-wrap rows-section">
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
