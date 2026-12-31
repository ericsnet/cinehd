import { NextResponse } from "next/server";
import { canWatchLiveTv, userFromRequest } from "@/lib/rights";
import { proxyLiveResponse, verifyLiveToken } from "@/lib/live";
import { BASE_PATH } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = userFromRequest(request);
  if (!canWatchLiveTv(user)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const requestUrl = new URL(request.url);
  const targetUrl = verifyLiveToken(requestUrl.searchParams.get("u") || "");
  if (!targetUrl) {
    return NextResponse.json({ error: "invalid-token" }, { status: 400 });
  }
  return proxyLiveResponse({
    targetUrl,
    range: request.headers.get("range"),
    accept: request.headers.get("accept"),
    basePath: BASE_PATH,
  });
}
