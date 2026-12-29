import { NextResponse } from "next/server";
import { getTitleBySlug } from "@/lib/service";
import { tmdbSeasonEpisodes } from "@/lib/tmdb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string; n: string }> },
) {
  const { slug, n } = await context.params;
  const seasonNumber = Math.max(1, Number(n) || 1);
  const title = await getTitleBySlug(slug);
  if (!title) return NextResponse.json({ error: "notfound" }, { status: 404 });
  if (title.type !== "tv") return NextResponse.json({ episodes: [] });
  let season = title.seasons?.find((item) => item.seasonNumber === seasonNumber);
  if (season && !season.episodes.length) {
    const remote = await tmdbSeasonEpisodes(title, seasonNumber);
    if (remote.length) {
      season.episodes = remote;
      const full = await getTitleBySlug(slug);
      if (full) {
        const target = full.seasons?.find((item) => item.seasonNumber === seasonNumber);
        if (target) season = target;
      }
    }
  }
  return NextResponse.json(
    {
      season: seasonNumber,
      name: season?.name || `Temporada ${seasonNumber}`,
      episodes: season?.episodes || [],
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
