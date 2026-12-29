import { NextResponse } from "next/server";
import { allTitles, titleSummary } from "@/lib/store";
import { tmdbConfigured, tmdbPerson } from "@/lib/tmdb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface PersonPayload {
  id: number;
  name: string;
  profilePath: string | null;
  knownFor: ReturnType<typeof titleSummary>[];
  configured: boolean;
}

const personCache = new Map<number, { at: number; data: PersonPayload }>();
const PERSON_TTL = 10 * 60 * 1000;
const MAX_PERSON_CACHE = 500;

function localPerson(personId: number): PersonPayload | null {
  const titles = allTitles().filter((title) =>
    (title.cast || []).some((member) => member.id === personId),
  );
  const first = titles[0]?.cast.find((member) => member.id === personId);
  if (!first) return null;
  return {
    id: personId,
    name: first.name,
    profilePath: first.profilePath || null,
    knownFor: titles.map(titleSummary),
    configured: tmdbConfigured(),
  };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!/^[1-9]\d{0,9}$/.test(id)) {
    return NextResponse.json({ error: "invalid-id" }, { status: 400 });
  }
  const personId = Number(id);
  if (!Number.isSafeInteger(personId) || personId <= 0) {
    return NextResponse.json({ error: "invalid-id" }, { status: 400 });
  }
  const cached = personCache.get(personId);
  if (cached && Date.now() - cached.at < PERSON_TTL) {
    return NextResponse.json(cached.data, { headers: { "Cache-Control": "no-store" } });
  }
  if (tmdbConfigured()) {
    try {
      const remote = await tmdbPerson(personId);
      if (remote) {
        const payload: PersonPayload = {
          id: remote.id,
          name: remote.name,
          profilePath: remote.profilePath,
          knownFor: remote.titles.map(titleSummary),
          configured: true,
        };
        if (personCache.size >= MAX_PERSON_CACHE) {
          const oldest = personCache.keys().next().value;
          if (oldest !== undefined) personCache.delete(oldest);
        }
        personCache.set(personId, { at: Date.now(), data: payload });
        return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
      }
    } catch (error) {
      console.error("[proxyhd] person credits error:", error);
    }
  }
  const local = localPerson(personId);
  if (!local) {
    return NextResponse.json(
      { id: personId, name: "", profilePath: null, knownFor: [], configured: tmdbConfigured() },
      { status: 404 },
    );
  }
  return NextResponse.json(local, { headers: { "Cache-Control": "no-store" } });
}
