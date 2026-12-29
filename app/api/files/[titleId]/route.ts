import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  // Las películas no se almacenan en el servidor: siempre se sirven en remoto.
  return NextResponse.json(
    { local: false, quality: null, langs: [], subs: [], downloading: false },
    { headers: { "Cache-Control": "no-store" } },
  );
}
