import { NextResponse } from "next/server";
import { userFromRequest } from "@/lib/rights";
import { listStorageJobs, listStoredMovies } from "@/lib/storage";
import { apiUrl } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const slug = String(url.searchParams.get("slug") || "").trim();
  if (!slug) return NextResponse.json({ items: [] }, { status: 400 });
  const user = userFromRequest(request);
  if (!user.username) return NextResponse.json({ items: [] }, { status: 401 });

  const byKey = new Map<
    string,
    {
      id: string;
      slug: string;
      title: string;
      status: string;
      progress: number;
      message: string;
      error: string;
      bytes: number;
      total: number;
      season?: number;
      episode?: number;
      episodeName?: string;
      url?: string;
      updatedAt: number;
    }
  >();

  for (const item of listStoredMovies()) {
    if (item.slug !== slug) continue;
    const id = item.id || item.slug;
    byKey.set(id, {
      id,
      slug: item.slug,
      title: item.title,
      status: "done",
      progress: 100,
      message: "Listo para descargar.",
      error: "",
      bytes: item.size,
      total: item.size,
      season: item.season,
      episode: item.episode,
      episodeName: item.episodeName,
      url: `${apiUrl(`/api/movies/stored/${encodeURIComponent(id)}/file`)}?download=1`,
      updatedAt: item.updatedAt,
    });
  }

  for (const job of listStorageJobs()) {
    if (job.slug !== slug) continue;
    const active = ["queued", "downloading", "processing"].includes(job.status);
    const done = job.status === "done";
    if (!active && !done && job.status === "queued") continue;
    // Los trabajos activos y los más recientes mandan sobre el almacenado.
    if (job.status === "error" || active || !byKey.has(job.id)) {
      byKey.set(job.id, {
        id: job.id,
        slug: job.slug,
        title: job.title,
        status: job.status,
        progress: job.progress || 0,
        message: job.message || "",
        error: job.error || "",
        bytes: job.bytes || 0,
        total: job.total || 0,
        season: job.season,
        episode: job.episode,
        episodeName: job.episodeName,
        url: done
          ? `${apiUrl(`/api/movies/stored/${encodeURIComponent(job.id)}/file`)}?download=1`
          : undefined,
        updatedAt: job.updatedAt,
      });
    }
  }

  const items = [...byKey.values()].sort((a, b) => {
    const as = a.season || 0;
    const bs = b.season || 0;
    if (as !== bs) return as - bs;
    const ae = a.episode || 0;
    const be = b.episode || 0;
    if (ae !== be) return ae - be;
    return b.updatedAt - a.updatedAt;
  });
  return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
}
