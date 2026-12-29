import Link from "next/link";
import type { TitleSummary } from "@/lib/types";
import { formatRating, imgSrcSet, mediaUrl } from "@/lib/utils";

const POSTER_WIDTHS = [240, 400, 600, 800];

export function TitleCard({
  item,
  priority = false,
}: {
  item: TitleSummary;
  priority?: boolean;
}) {
  const href = item.type === "movie" ? `/pelicula/${item.slug}` : `/serie/${item.slug}`;
  const seed = `${item.type}-${item.id}`;
  const src = mediaUrl(item.posterPath, "poster", 400, "webp", seed);
  const srcSet = imgSrcSet(item.posterPath, "poster", POSTER_WIDTHS, "webp", seed);
  return (
    <article className="card">
      <Link href={href} aria-label={`${item.title} (${item.year})`}>
        <div className="card-poster">
          <img
            src={src}
            srcSet={srcSet}
            sizes="(max-width: 640px) 142px, (max-width: 1024px) 170px, 196px"
            alt={`Póster de ${item.title}`}
            width={400}
            height={600}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
          />
          <span className="card-rating">★ {formatRating(item.rating)}</span>
          <div className="card-overlay">
            <p className="card-overview">{item.overview}</p>
            <div className="card-bottom">
              <span>{item.year}</span>
              <span>{item.type === "movie" ? "Película" : "Serie"}</span>
            </div>
          </div>
        </div>
        <h3 className="card-title">{item.title}</h3>
        <p className="card-sub">
          {item.type === "movie" ? "Película" : "Serie"} · {item.year}
        </p>
      </Link>
    </article>
  );
}
