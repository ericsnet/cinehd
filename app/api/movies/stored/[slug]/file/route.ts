import fs from "node:fs";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { canAccessStoredMovie, canMovieRight, userFromRequest } from "@/lib/rights";
import { getStoredMovie, storedVideoPath } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const user = userFromRequest(request);
  const meta = getStoredMovie(slug);
  const file = storedVideoPath(slug);
  if (!meta || !fs.existsSync(file)) {
    return NextResponse.json({ error: "notfound" }, { status: 404 });
  }
  const wantsDownload = new URL(request.url).searchParams.get("download") === "1";
  const titleSlug = meta.slug || slug;
  if (!canAccessStoredMovie(user, titleSlug) && !(wantsDownload && canMovieRight(user, titleSlug, "download"))) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const stat = fs.statSync(file);
  const range = request.headers.get("range");
  if (range) {
    const match = range.match(/bytes=(\d*)-(\d*)/);
    const start = match && match[1] ? Math.max(0, Number(match[1])) : 0;
    const end =
      match && match[2]
        ? Math.min(stat.size - 1, Number(match[2]))
        : Math.min(stat.size - 1, start + 4 * 1024 * 1024);
    if (start >= stat.size || start > end) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${stat.size}` } });
    }
    const stream = fs.createReadStream(file, { start, end });
    return new Response(Readable.toWeb(stream) as ReadableStream, {
      status: 206,
      headers: {
        "Content-Type": "video/mp4",
        "Accept-Ranges": "bytes",
        "Content-Range": `bytes ${start}-${end}/${stat.size}`,
        "Content-Length": String(end - start + 1),
        "Cache-Control": "private, no-store",
      },
    });
  }
  const stream = fs.createReadStream(file);
  const headers: Record<string, string> = {
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    "Content-Length": String(stat.size),
    "Cache-Control": "private, no-store",
  };
  if (wantsDownload) {
    const episodeLabel = meta.season && meta.episode ? ` - T${meta.season} E${meta.episode}` : "";
    headers["Content-Disposition"] = `attachment; filename*=UTF-8''${encodeURIComponent(`${meta.title}${episodeLabel}.mp4`)}`;
  }
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    status: 200,
    headers,
  });
}
