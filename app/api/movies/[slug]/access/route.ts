import { NextResponse } from "next/server";
import { findTitleBySlug } from "@/lib/store";
import { canMovieRight, userFromRequest, isCreator } from "@/lib/rights";
import { buyMovieUrl, movieIndividualToken } from "@/lib/movieShop";
import { getStoredMovie } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const user = userFromRequest(request);
  const title = findTitleBySlug(slug);
  const stored = getStoredMovie(slug);
  const body = {
    slug,
    creator: isCreator(user),
    canDownload: canMovieRight(user, slug, "download"),
    canStore: canMovieRight(user, slug, "store"),
    stored: Boolean(stored),
    purchaseAvailable: Boolean(movieIndividualToken()),
    buyUrl: buyMovieUrl(slug, title?.title || slug),
  };
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}
