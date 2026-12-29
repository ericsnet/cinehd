import { NextResponse } from "next/server";
import { getStorageJob, getStoredMovie } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const job = getStorageJob(id);
  if (job) return NextResponse.json(job, { headers: { "Cache-Control": "no-store" } });
  const stored = getStoredMovie(id);
  if (stored) {
    return NextResponse.json(
      {
        id: stored.slug,
        slug: stored.slug,
        title: stored.title,
        status: "done",
        bytes: stored.size,
        total: stored.size,
        progress: 100,
        message: "Película guardada en el servidor.",
        error: "",
        createdAt: stored.createdAt,
        updatedAt: stored.updatedAt,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  return NextResponse.json({ error: "notfound" }, { status: 404 });
}
