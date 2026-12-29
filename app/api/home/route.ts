import { NextResponse } from "next/server";
import { getHome } from "@/lib/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const lang = url.searchParams.get("lang") === "en" ? "en" : "es";
  const payload = await getHome(lang);
  return NextResponse.json(payload, {
    headers: { "Cache-Control": "no-store" },
  });
}
