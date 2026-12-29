import { NextResponse } from "next/server";
import { getTitleBySlug } from "@/lib/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const title = await getTitleBySlug(slug);
  if (!title) return NextResponse.json({ error: "notfound" }, { status: 404 });
  return NextResponse.json(
    { cast: title.cast, id: title.tmdbId, type: title.type },
    { headers: { "Cache-Control": "no-store" } },
  );
}
