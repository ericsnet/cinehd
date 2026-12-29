import { NextResponse } from "next/server";
import { getTitleBySlug } from "@/lib/service";
import { canMovieRight, userFromRequest } from "@/lib/rights";
import { buyMovieUrl } from "@/lib/movieShop";
import { getStoredMovie, startStorageJob } from "@/lib/storage";
import { apiUrl } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const url = new URL(request.url);
  const site = (request.headers.get("sec-fetch-site") || "").toLowerCase();
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") || "";
  if (site === "cross-site") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  if (origin) {
    try {
      if (new URL(origin).host !== host) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    } catch {
      return NextResponse.json({ error: "forbidden" }, { status: 403 });
    }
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
  const checkOnly = url.searchParams.get("check") === "1";
  const storedResponse = () => {
    const storedUrl = `${apiUrl(`/api/movies/stored/${encodeURIComponent(slug)}/file`)}?download=1`;
    if (checkOnly) {
      return NextResponse.json(
        { ok: true, url: storedUrl },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.redirect(new URL(storedUrl, request.url), 302);
  };
  if (getStoredMovie(slug)) return storedResponse();
  const job = await startStorageJob(title);
  if (job.error === "no_direct_source") {
    return NextResponse.json(
      { error: "no_direct_source", message: "No hay una fuente descargable para esta película." },
      { status: 404 },
    );
  }
  if (job.status === "done") return storedResponse();
  return NextResponse.json(
    { ok: true, pending: true, slug, job },
    { status: 202, headers: { "Cache-Control": "no-store" } },
  );
}
