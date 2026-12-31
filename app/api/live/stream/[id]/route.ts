import { NextResponse } from "next/server";
import { canWatchLiveTv, userFromRequest } from "@/lib/rights";
import { findLiveChannelById, getLiveChannels, proxyLiveResponse } from "@/lib/live";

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
  const requestUrl = new URL(request.url);
  const suffix = `/api/live/stream/${encodeURIComponent(id)}`;
  const basePath = requestUrl.pathname.endsWith(suffix)
    ? requestUrl.pathname.slice(0, -suffix.length)
    : "";
  return proxyLiveResponse({
    targetUrl: channel.url,
    range: request.headers.get("range"),
    accept: request.headers.get("accept"),
    basePath,
  });
}
