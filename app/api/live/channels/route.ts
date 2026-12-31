import { NextResponse } from "next/server";
import { canWatchLiveTv, userFromRequest } from "@/lib/rights";
import { getLiveChannels, signLiveUrl } from "@/lib/live";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = userFromRequest(request);
  if (!canWatchLiveTv(user)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const { channels, updatedAt } = await getLiveChannels();
  const items = channels.map((channel) => ({
    id: channel.id,
    name: channel.name,
    tvgId: channel.tvgId,
    category: channel.category,
    categories: channel.categories,
    hls: channel.hls,
    geoBlocked: channel.geoBlocked,
    not24h: channel.not24h,
    quality: channel.quality || null,
    logo: channel.logoUrl ? `/api/live/proxy?u=${encodeURIComponent(signLiveUrl(channel.logoUrl))}` : null,
  }));
  return NextResponse.json(
    { items, updatedAt },
    { headers: { "Cache-Control": "no-store" } },
  );
}
