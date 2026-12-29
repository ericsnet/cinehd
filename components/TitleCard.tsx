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
    <article className="group">
      <Link
        href={href}
        aria-label={`${item.title} (${item.year})`}
        className="relative block aspect-[2/3] w-full overflow-hidden rounded-lg bg-white/[0.04]"
      >
        <img
          src={src}
          srcSet={srcSet}
          sizes="(max-width: 640px) 140px, 150px"
          alt={`Póster de ${item.title}`}
          width={400}
          height={600}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
        <span className="absolute left-1.5 top-1.5 z-20 rounded bg-black/50 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-white/70 backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-0">
          {item.type === "movie" ? "Película" : "Serie"}
        </span>
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-100 transition-opacity duration-200 md:opacity-0 md:group-hover:opacity-100" />
        <div className="absolute inset-x-0 bottom-0 p-2.5 transition-all duration-200 md:translate-y-1 md:opacity-0 md:group-hover:translate-y-0 md:group-hover:opacity-100">
          <p className="truncate text-xs font-medium">{item.title}</p>
          <div className="mt-0.5 flex items-center justify-between text-[10px] text-white/50">
            <span>{item.year}</span>
            <span className="flex items-center gap-0.5 text-amber-400/70">★ {formatRating(item.rating)}</span>
          </div>
        </div>
      </Link>
    </article>
  );
}
