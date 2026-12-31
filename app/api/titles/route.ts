import { NextResponse } from "next/server";
import { browseTitles, getRow } from "@/lib/service";
import { titleSummary } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const row = url.searchParams.get("row");
  if (row) {
    const items = await getRow(row);
    return NextResponse.json(
      { items: items.map(titleSummary), row },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  const result = await browseTitles({
    type: url.searchParams.get("type") || undefined,
    genre: url.searchParams.get("genre") || undefined,
    year: url.searchParams.get("year") || undefined,
    sort: url.searchParams.get("sort") || undefined,
    query: url.searchParams.get("q") || undefined,
    anime: url.searchParams.get("anime") === "1",
    page: Number(url.searchParams.get("page") || 1),
  });
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
