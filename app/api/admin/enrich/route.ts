import { NextResponse } from "next/server";
import { enrichCatalog } from "@/lib/enrich";
import { userFromRequest } from "@/lib/rights";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

let running = false;

export async function GET(request: Request) {
  const user = userFromRequest(request);
  if (!["creator", "admin", "moderator"].includes(user.role)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  if (running) {
    return NextResponse.json({ error: "already-running" }, { status: 409 });
  }
  const url = new URL(request.url);
  const prewarm = url.searchParams.get("prewarm") !== "0";
  running = true;
  try {
    const result = await enrichCatalog({ prewarm });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } finally {
    running = false;
  }
}
