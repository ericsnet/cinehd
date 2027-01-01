import { NextResponse } from "next/server";
import { dailymotionMasterPlaylist } from "@/lib/trailers";
import { BASE_PATH } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const playlist = await dailymotionMasterPlaylist(id, BASE_PATH, "/api/trailer/proxy");
  if (!playlist) {
    return NextResponse.json({ error: "notfound" }, { status: 404 });
  }
  return new Response(playlist, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.apple.mpegurl; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
