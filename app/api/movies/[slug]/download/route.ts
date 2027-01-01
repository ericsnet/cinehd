import { NextResponse } from "next/server";
import { getTitleBySlug } from "@/lib/service";
import { canMovieRight, userFromRequest } from "@/lib/rights";
import { buyMovieUrl } from "@/lib/movieShop";
import { getStoredMovie, startStorageJob, storageKey } from "@/lib/storage";
import { apiUrl } from "@/lib/utils";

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

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  if (!sameOriginRequest(request)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const url = new URL(request.url);
  const user = userFromRequest(request);
  const title = await getTitleBySlug(slug);
  if (!title) return NextResponse.json({ error: "notfound" }, { status: 404 });
  if (!canMovieRight(user, slug, "download")) {
    return NextResponse.json(
      { error: "payment_required", buyUrl: buyMovieUrl(slug, title.title) },
      { status: 403 },
    );
  }
  const season = title.type === "tv" ? Math.max(1, Number(url.searchParams.get("s") || 1) || 1) : undefined;
  const episode = title.type === "tv" ? Math.max(1, Number(url.searchParams.get("e") || 1) || 1) : undefined;
  const key = storageKey(slug, season, episode);
  const checkOnly = url.searchParams.get("check") === "1";
  const storedResponse = () => {
    const storedUrl = `${apiUrl(`/api/movies/stored/${encodeURIComponent(key)}/file`)}?download=1`;
    if (checkOnly) {
      return NextResponse.json(
        { ok: true, url: storedUrl, key, season, episode },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.redirect(new URL(storedUrl, request.url), 302);
  };
  if (getStoredMovie(key)) return storedResponse();

  const episodeName =
    title.type === "tv"
      ? title.seasons
          ?.find((item) => item.seasonNumber === season)
          ?.episodes?.find((item) => item.episodeNumber === episode)?.name
      : undefined;
  const job = await startStorageJob(title, { season, episode, episodeName });
  if (job.status === "done") return storedResponse();
  if (job.error === "no_direct_source") {
    return NextResponse.json(
      { error: "no_direct_source", message: job.message || "No hay una fuente descargable para este título." },
      { status: 404 },
    );
  }
  return NextResponse.json(
    { ok: true, pending: true, slug, key, season, episode, job },
    { status: 202, headers: { "Cache-Control": "no-store" } },
  );
}
