import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json([], { headers: { "Cache-Control": "no-store" } });
}

export async function POST() {
  return NextResponse.json(
    {
      error: "downloads_disabled",
      message:
        "Las películas no se guardan en el servidor. Usa el botón de descarga del navegador si quieres guardar una copia local.",
    },
    { status: 403 },
  );
}
