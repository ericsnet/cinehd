import { NextResponse } from "next/server";
import { searchAll } from "@/lib/service";
import { titleSummary } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = String(url.searchParams.get("q") || "").trim();
  if (q.length < 2) return NextResponse.json({ q, results: [] });
  const results = await searchAll(q);
  return NextResponse.json(
    { q, results: results.map(titleSummary) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
