import { NextResponse } from "next/server";
import { canAccessStoredMovie, userFromRequest } from "@/lib/rights";
import { listStoredMovies } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = userFromRequest(request);
  const items = listStoredMovies().map((item) => ({
    ...item,
    canAccess: canAccessStoredMovie(user, item.slug),
  }));
  return NextResponse.json(
    { items },
    { headers: { "Cache-Control": "no-store" } },
  );
}
