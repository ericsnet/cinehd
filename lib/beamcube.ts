import type { Title } from "./types";

const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

export interface BeamcubeStream {
  url: string;
  height: number;
  type: string;
}

function beamcubeId(title: Title): string {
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

export async function beamcubeSources(title: Title): Promise<BeamcubeStream[]> {
  const params = new URLSearchParams({ id: beamcubeId(title) });
  if (title.type === "tv") {
    params.set("s", "1");
    params.set("e", "1");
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

export async function beamcubePlaySource(title: Title): Promise<BeamcubeStream | null> {
  const sources = await beamcubeSources(title);
  return sources[0] || null;
}

export const BEAMCUBE_UA = UA;
