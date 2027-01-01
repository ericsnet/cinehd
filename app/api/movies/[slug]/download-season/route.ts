import { NextResponse } from "next/server";
import { getTitleBySlug } from "@/lib/service";
import { tmdbSeasonEpisodes } from "@/lib/tmdb";
import { canMovieRight, userFromRequest } from "@/lib/rights";
import { buyMovieUrl } from "@/lib/movieShop";
import { startStorageJob } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sameOriginRequest(request: Request): boolean {
  const site = (request.headers.get("sec-fetch-site") || "").toLowerCase();
  if (site === "cross-site") return false;
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") || "";
  if (!origin) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  if (!sameOriginRequest(request)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const user = userFromRequest(request);
  const title = await getTitleBySlug(slug);
  if (!title) return NextResponse.json({ error: "notfound" }, { status: 404 });
  if (!canMovieRight(user, slug, "download")) {
    return NextResponse.json(
      { error: "payment_required", buyUrl: buyMovieUrl(slug, title.title) },
      { status: 403 },
    );
  }
  if (title.type !== "tv") {
    return NextResponse.json({ error: "not-tv" }, { status: 400 });
  }
  const body = (await request.json().catch(() => ({}))) as { season?: number };
  const seasonNumber = Math.max(1, Number(body.season) || 1);
  const season = title.seasons?.find((item) => item.seasonNumber === seasonNumber);
  let episodes = season?.episodes || [];
  if (!episodes.length) {
    const remote = await tmdbSeasonEpisodes(title, seasonNumber);
    episodes = remote;
  }
  if (!episodes.length) {
    return NextResponse.json(
      { error: "no_episodes", message: "No se encontraron episodios para esa temporada." },
      { status: 404 },
    );
  }
  const jobs = [];
  for (const episode of episodes) {
    jobs.push(
      await startStorageJob(title, {
        season: seasonNumber,
        episode: episode.episodeNumber,
        episodeName: episode.name,
      }),
    );
  }
  return NextResponse.json(
    { ok: true, jobs },
    { status: 202, headers: { "Cache-Control": "no-store" } },
  );
}
