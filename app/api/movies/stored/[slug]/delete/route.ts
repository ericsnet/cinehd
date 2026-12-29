import { NextResponse } from "next/server";
import { isCreator, userFromRequest } from "@/lib/rights";
import { deleteStoredMovie } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const user = userFromRequest(request);
  if (!isCreator(user)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const removed = deleteStoredMovie(slug);
  return NextResponse.json({ ok: true, removed }, { headers: { "Cache-Control": "no-store" } });
}
