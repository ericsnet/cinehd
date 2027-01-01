import type { Title } from "./types";

const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

export interface BeamcubeStream {
  url: string;
  height: number;
  type: string;
}

function beamcubeId(title: Pick<Title, "imdbId" | "tmdbId">): string {
  return title.imdbId || String(title.tmdbId);
}

export function beamcubeEmbedUrl(
  title: Pick<Title, "type" | "imdbId" | "tmdbId">,
  season?: number,
  episode?: number,
): string {
  const id = encodeURIComponent(title.imdbId || String(title.tmdbId));
  const base = "https://embed.beamcube.top/embed";
  if (title.type === "tv" && season && episode) {
    return `${base}/tv/${id}/${season}/${episode}`;
  }
  return `${base}/movie/${id}`;
}

const directSourceCache = new Map<string, { at: number; ok: boolean }>();
const DIRECT_SOURCE_TTL_OK = 10 * 60 * 1000;
const DIRECT_SOURCE_TTL_MISS = 60 * 1000;

export async function beamcubeHasDirectSource(
  title: Pick<Title, "type" | "imdbId" | "tmdbId">,
  season?: number,
  episode?: number,
): Promise<boolean> {
  const id = beamcubeId(title);
  const cacheKey = `${id}|${title.type}|${season || 0}|${episode || 0}`;
  const cached = directSourceCache.get(cacheKey);
  if (cached && Date.now() - cached.at < (cached.ok ? DIRECT_SOURCE_TTL_OK : DIRECT_SOURCE_TTL_MISS)) {
    return cached.ok;
  }
  const params = new URLSearchParams({ id });
  if (title.type === "tv" && season && episode) {
    params.set("s", String(season));
    params.set("e", String(episode));
  }
  let ok = false;
  try {
    const response = await fetch(`https://embed.beamcube.top/api/play?${params.toString()}`, {
      headers: {
        "User-Agent": UA,
        Accept: "application/json",
        Referer: "https://embed.beamcube.top/",
        Origin: "https://embed.beamcube.top",
      },
      signal: AbortSignal.timeout(6000),
    });
    if (response.ok) {
      const data = (await response.json()) as { sources?: Array<{ file?: string }> };
      ok = (data.sources || []).some(
        (source) => Boolean(source.file) && /^https?:\/\//i.test(String(source.file)),
      );
    }
  } catch {
    ok = false;
  }
  directSourceCache.set(cacheKey, { at: Date.now(), ok });
  if (directSourceCache.size > 500) {
    directSourceCache.delete(directSourceCache.keys().next().value as string);
  }
  return ok;
}

export async function beamcubeSources(
  title: Title,
  season?: number,
  episode?: number,
): Promise<BeamcubeStream[]> {
  const params = new URLSearchParams({ id: beamcubeId(title) });
  if (title.type === "tv") {
    params.set("s", String(Math.max(1, Number(season) || 1)));
    params.set("e", String(Math.max(1, Number(episode) || 1)));
  }
  const response = await fetch(`https://embed.beamcube.top/api/play?${params.toString()}`, {
    headers: {
      "User-Agent": UA,
      Accept: "application/json",
      Referer: "https://embed.beamcube.top/",
      Origin: "https://embed.beamcube.top",
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) return [];
  const length = Number(response.headers.get("content-length") || 0);
  if (Number.isFinite(length) && length > 512 * 1024) return [];
  const text = await response.text();
  if (Buffer.byteLength(text, "utf8") > 512 * 1024) return [];
  let data: { sources?: Array<{ file?: string; type?: string; height?: number }> };
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  return (data.sources || []).slice(0, 20)
    .filter((source) => Boolean(source.file) && /^https?:\/\//i.test(String(source.file)))
    .map((source) => ({
      url: String(source.file),
      type: String(source.type || "hls"),
      height: Number(source.height) || 0,
    }))
    .sort((a, b) => b.height - a.height);
}

export async function beamcubePlaySource(
  title: Title,
  season?: number,
  episode?: number,
): Promise<BeamcubeStream | null> {
  const sources = await beamcubeSources(title, season, episode);
  return sources[0] || null;
}

export const BEAMCUBE_UA = UA;
