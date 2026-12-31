import { NextResponse } from "next/server";
import { canWatchLiveTv, userFromRequest } from "@/lib/rights";
import { findLiveChannelById, getLiveChannels, proxyLiveResponse } from "@/lib/live";
import { BASE_PATH } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = userFromRequest(request);
  if (!canWatchLiveTv(user)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { id } = await params;
  const { channels } = await getLiveChannels();
  const channel = findLiveChannelById(channels, id);
  if (!channel) {
    return NextResponse.json({ error: "not-found" }, { status: 404 });
  }
  return proxyLiveResponse({
    targetUrl: channel.url,
    range: request.headers.get("range"),
    accept: request.headers.get("accept"),
    basePath: BASE_PATH,
  });
}
