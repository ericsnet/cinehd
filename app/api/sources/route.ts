import { NextResponse } from "next/server";
import { findTitleByTmdbId } from "@/lib/store";
import type { SourceItem } from "@/lib/types";
import { canUseBeamcube, canUseBingeApi, userFromRequest } from "@/lib/rights";
import { beamcubeEmbedUrl, beamcubeHasDirectSource } from "@/lib/beamcube";
import { bingeApiEmbedUrl } from "@/lib/bingeapi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function vidariumSource(
  tmdb: string,
  type: string,
  season?: number,
  episode?: number,
): SourceItem | null {
  const numeric = Number(tmdb);
  if (!Number.isFinite(numeric)) return null;
  const title = findTitleByTmdbId(numeric, type === "tv" ? "tv" : "movie");
  const id = title?.imdbId || String(numeric);
  const base = "https://vidarium.st/embed";
  if (type === "tv") {
    return {
      source: "Online 1",
      kind: "Embed",
      url: `${base}/tv/${encodeURIComponent(id)}/${season || 1}/${episode || 1}`,
      score: 100,
      language: "Inglés",
    };
  }
  return {
    source: "Online 1",
    kind: "Embed",
    url: `${base}/movie/${encodeURIComponent(id)}`,
    score: 100,
    language: "Inglés",
  };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const tmdb = url.searchParams.get("tmdb") || "";
  const type = url.searchParams.get("type") || "movie";
  const season = Number(url.searchParams.get("season") || 0) || undefined;
  const episode = Number(url.searchParams.get("episode") || 0) || undefined;
  if (!tmdb) {
    return NextResponse.json({ error: "missing-tmdb", sources: [] }, { status: 400 });
  }
  const sources: SourceItem[] = [];
  const user = userFromRequest(request);
  const numeric = Number(tmdb);
  const title = Number.isFinite(numeric) ? findTitleByTmdbId(numeric, type === "tv" ? "tv" : "movie") : undefined;

  const vidarium = vidariumSource(tmdb, type, season, episode);
  if (vidarium) sources.push(vidarium);

  if (
    canUseBeamcube(user) &&
    (await beamcubeHasDirectSource(
      title || { type: type === "movie" ? "movie" : "tv", imdbId: undefined, tmdbId: numeric },
      season,
      episode,
    ))
  ) {
    sources.push({
      source: "Online 2",
      kind: "Embed",
      url: beamcubeEmbedUrl(
        title || { type: type === "tv" ? "tv" : "movie", imdbId: undefined, tmdbId: numeric },
        season || 1,
        episode || 1,
      ),
      score: 80,
      language: "Inglés",
    });
  }

  if (canUseBingeApi(user)) {
    const bingeTitle =
      title ||
      (Number.isFinite(numeric) && numeric > 0
        ? { type: type === "tv" ? ("tv" as const) : ("movie" as const), tmdbId: numeric }
        : null);
    if (bingeTitle) {
      sources.push({
        source: "Online 3",
        kind: "Embed",
        url: bingeApiEmbedUrl(
          bingeTitle,
          type === "tv" ? season || 1 : undefined,
          type === "tv" ? episode || 1 : undefined,
        ),
        score: 85,
        language: "Inglés",
      });
    }
  }

  return NextResponse.json(sources, { headers: { "Cache-Control": "no-store" } });
}
