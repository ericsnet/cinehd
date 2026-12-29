import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 60;
const MAX_BODY = 16 * 1024;
const buckets = new Map<string, { start: number; count: number }>();

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for") || "";
  return forwarded.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

export async function POST(request: Request) {
  const now = Date.now();
  const key = clientKey(request);
  let bucket = buckets.get(key);
  if (!bucket || now - bucket.start > WINDOW_MS) {
    bucket = { start: now, count: 0 };
    buckets.set(key, bucket);
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) {
        if (now - v.start > WINDOW_MS) buckets.delete(k);
      }
    }
  }
  bucket.count += 1;
  if (bucket.count > MAX_PER_WINDOW) {
    return new NextResponse(null, { status: 204 });
  }
  const length = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(length) && length > MAX_BODY) {
    return new NextResponse(null, { status: 204 });
  }
  try {
    const text = await request.text();
    if (Buffer.byteLength(text, "utf8") > MAX_BODY) {
      return new NextResponse(null, { status: 204 });
    }
    const body = JSON.parse(text) as {
      message?: unknown;
      stack?: unknown;
      url?: unknown;
      ua?: unknown;
    };
    console.error(
      "[proxyhd][client-error]",
      JSON.stringify({
        message: String(body.message || "").slice(0, 800),
        stack: String(body.stack || "").slice(0, 3000),
        url: String(body.url || "").slice(0, 500),
        ua: String(body.ua || "").slice(0, 300),
      }),
    );
  } catch {
    // Ignorar informes mal formados.
  }
  return new NextResponse(null, { status: 204 });
}
