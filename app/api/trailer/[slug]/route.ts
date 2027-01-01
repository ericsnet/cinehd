import { NextResponse } from "next/server";
import { getTitleBySlug } from "@/lib/service";
import { findTrailers } from "@/lib/trailers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const title = await getTitleBySlug(slug);
  if (!title) return NextResponse.json({ error: "notfound", trailers: [] }, { status: 404 });
  const trailers = await findTrailers(title);
  return NextResponse.json(
    { trailers },
    { headers: { "Cache-Control": "private, max-age=300" } },
  );
}
