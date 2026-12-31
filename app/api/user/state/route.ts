import { NextResponse } from "next/server";
import { mergeUserState, readUserState } from "@/lib/userState";

export const runtime = "nodejs";

const MAX_BODY = 32 * 1024;

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const forwardedHost = String(request.headers.get("x-forwarded-host") || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  const host = forwardedHost || String(request.headers.get("host") || "").trim().toLowerCase();
  if (!host) return false;
  try {
    return new URL(origin).host.toLowerCase() === host;
  } catch {
    return false;
  }
}

async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  const length = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(length) && length > MAX_BODY) return null;
  const text = await request.text();
  if (Buffer.byteLength(text, "utf8") > MAX_BODY) return null;
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
export const dynamic = "force-dynamic";

function usernameFrom(request: Request): string {
  const raw = request.headers.get("x-proxyhd-user");
  if (!raw) return "";
  try {
    return decodeURIComponent(raw);
  } catch {
    return "";
  }
}

const EMPTY_STATE = {
  watchlist: [],
  progress: {},
  source: {},
  history: [],
  liveFavorites: [],
  liveLast: "",
  updatedAt: 0,
};

export async function GET(request: Request) {
  const username = usernameFrom(request);
  if (!username) {
    return NextResponse.json(EMPTY_STATE, { headers: { "Cache-Control": "no-store" } });
  }
  const state = readUserState(username);
  return NextResponse.json(state, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const username = usernameFrom(request);
  if (!username) {
    return NextResponse.json(EMPTY_STATE, { headers: { "Cache-Control": "no-store" } });
  }
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const body = await readBody(request);
  if (!body) {
    return NextResponse.json({ error: "invalid-json" }, { status: 400 });
  }
  const state = mergeUserState(username, body);
  return NextResponse.json(state, { headers: { "Cache-Control": "no-store" } });
}
