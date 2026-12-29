import fs from "node:fs";
import { NextResponse } from "next/server";
import { ensureCachedImage } from "@/lib/images";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const imagePath = url.searchParams.get("p") || "";
  const width = Math.max(120, Math.min(1600, Number(url.searchParams.get("w")) || 600));
  const format = url.searchParams.get("f") === "avif" ? "avif" : "webp";
  if (!imagePath.startsWith("/") && !/^https?:\/\//i.test(imagePath)) {
    return NextResponse.json({ error: "invalid-image" }, { status: 400 });
  }
  const file = await ensureCachedImage(imagePath, width, format);
  if (!file || !fs.existsSync(file)) {
    return NextResponse.json({ error: "image-not-found" }, { status: 404 });
  }
  const buffer = fs.readFileSync(file);
  const type = file.endsWith(".avif") ? "image/avif" : "image/webp";
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": type,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
