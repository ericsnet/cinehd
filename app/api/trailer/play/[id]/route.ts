import { NextResponse } from "next/server";
import { dailymotionManifest } from "@/lib/trailers";
import { proxyLiveResponse } from "@/lib/live";
import { BASE_PATH } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAILYMOTION_PROXY_HEADERS: Record<string, string> = {
  Referer: "https://geo.dailymotion.com/",
  Origin: "https://geo.dailymotion.com",
  "Sec-Fetch-Dest": "empty",
  "Sec-Fetch-Mode": "cors",
  "Sec-Fetch-Site": "cross-site",
};

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const manifest = await dailymotionManifest(id);
  if (!manifest) {
    return NextResponse.json({ error: "notfound" }, { status: 404 });
  }
  return proxyLiveResponse({
    targetUrl: manifest,
    range: request.headers.get("range"),
    accept: request.headers.get("accept"),
    basePath: BASE_PATH,
    proxyPath: "/api/trailer/proxy",
    extraHeaders: DAILYMOTION_PROXY_HEADERS,
  });
}
