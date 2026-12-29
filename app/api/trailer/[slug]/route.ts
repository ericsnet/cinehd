import fs from "node:fs";
import { NextResponse } from "next/server";
import { trailerFile } from "@/lib/images";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const safe = slug.replace(/[^a-z0-9-]/gi, "");
  const file = trailerFile(safe);
  if (!safe || !fs.existsSync(file)) {
    return NextResponse.json({ error: "trailer_not_available" }, { status: 404 });
  }
  const stat = fs.statSync(file);
  const stream = fs.createReadStream(file);
  const webStream = new ReadableStream({
    start(controller) {
      stream.on("data", (chunk) => controller.enqueue(new Uint8Array(chunk as Buffer)));
      stream.on("end", () => controller.close());
      stream.on("error", (error) => controller.error(error));
    },
  });
  return new Response(webStream, {
    headers: {
      "Content-Type": "video/mp4",
      "Content-Length": String(stat.size),
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
