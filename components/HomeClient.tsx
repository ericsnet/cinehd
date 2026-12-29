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
  const reel = (data?.rows || []).flatMap((row) => row.items as TitleSummary[]).slice(0, 8);

  return (
    <>
      <section className="stage dark-island" aria-roledescription="carousel" aria-label="Featured">
        <div className="screen">
          <div className="screen-art" aria-hidden="true">
            <div className="stage-picture">
              {hero ? (
                <div style={{ backgroundImage: `url("${mediaUrl(hero.backdropPath, "backdrop", 500, "webp", `${hero.type}-${hero.id}-b`)}")` }}>
                  <img
                    src={mediaUrl(hero.backdropPath, "backdrop", 1280, "webp", `${hero.type}-${hero.id}-b`)}
                    alt=""
                    decoding="async"
                    data-on="true"
                  />
                </div>
              ) : null}
            </div>
            <div className="screen-shade" />
          </div>

          <div className="screen-corner">
            <div role="group" aria-label="Slideshow" className="caps">
              <button type="button" className="cap" aria-label="Pause the slideshow">
                <Icon name="pause" size={16} />
                <span className="tip" aria-hidden="true">Pause</span>
              </button>
            </div>
          </div>

          <div className="screen-floor">
            <div className="stage-copy">
              <h1>{hero ? <span>{hero.title}</span> : null}</h1>
              <div className="stage-more">
                <div>
                  {hero ? (
                    <>
                      <p className="facts">
                        <span className="facts-score">★ {formatRating(hero.rating)}</span>
                        <span>{hero.year}</span>
                        <span>{hero.type === "movie" ? "Movie" : "TV show"}</span>
                        <span>{(hero.genres || []).map((genre) => genre.name).slice(0, 2).join(", ")}</span>
                      </p>
                      <p className="stage-synopsis line-clamp-2">{hero.overview}</p>
                    </>
                  ) : null}
                </div>
              </div>
            </div>
            <div className="screen-actions">
              <Link href={heroHref} className="play">
                <span className="play-disc" aria-hidden="true">
                  <Icon name="play" size={18} />
                </span>
                <span className="play-words">
                  <span>Watch</span>
                </span>
              </Link>
              <div role="group" aria-label={hero?.title || "Featured"} className="caps">
                <button
                  type="button"
                  aria-pressed={hero ? watchlist.has(hero.slug) : false}
                  className="cap"
                  aria-label="Add to My list"
                  onClick={() => hero && watchlist.toggle(hero.slug)}
                >
                  <Icon name={hero && watchlist.has(hero.slug) ? "check" : "plus"} size={16} className="mark" />
                  <span className="tip" aria-hidden="true">My list</span>
                </button>
                <Link href={heroHref} className="cap" aria-label="Details">
                  <Icon name="info" size={16} />
                  <span className="tip" aria-hidden="true">Details</span>
                </Link>
              </div>
            </div>
          </div>
        </div>

        <div className="reel page-max page-x no-scrollbar" role="group" aria-label="Featured titles">
          {reel.map((item, index) => (
            <Link
              key={`${item.type}-${item.id}`}
              href={item.type === "movie" ? `/pelicula/${item.slug}` : `/serie/${item.slug}`}
              className="frame"
              aria-label={item.title}
              title={item.title}
              aria-current={index === 1 ? "true" : undefined}
            >
              <span className="frame-still">
                <img src={mediaUrl(item.posterPath || item.backdropPath, "poster", 500, "webp", `${item.type}-${item.id}`)} alt="" draggable={false} />
                <span className="frame-title">
                  <span>{item.title}</span>
                </span>
              </span>
              <span className="frame-line">
                {index === 1 ? <span /> : null}
              </span>
            </Link>
          ))}
        </div>
      </section>

      <div className="b-blocks">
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
      </div>
    </>
  );
}
