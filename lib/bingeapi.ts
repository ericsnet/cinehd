import type { Title } from "./types";

export const BINGEAPI_ORIGIN = "https://bingeapi.st";

function bingeApiId(title: Pick<Title, "imdbId" | "tmdbId">): string {
  const numeric = Number(title.tmdbId);
  if (Number.isFinite(numeric) && numeric > 0) return String(numeric);
  return title.imdbId || "";
}

export function bingeApiEmbedUrl(
  title: Pick<Title, "type" | "imdbId" | "tmdbId">,
  season?: number,
  episode?: number,
): string {
  const id = encodeURIComponent(bingeApiId(title) || String(title.imdbId || ""));
  const base = `${BINGEAPI_ORIGIN}/embed`;
  if (title.type === "tv" && season && episode) {
    return `${base}/tv/${id}/${Math.max(1, Math.floor(season))}/${Math.max(1, Math.floor(episode))}`;
  }
  return `${base}/movie/${id}`;
}

export function bingeApiPlayerUrl(sourceUrl: string, type: "movie" | "tv"): string {
  try {
    const url = new URL(sourceUrl);
    url.searchParams.set("theme", "dark");
    url.searchParams.set("autoplay", "1");
    url.searchParams.set("resume", "0");
    url.searchParams.set("download", "0");
    if (type === "tv") {
      // El cambio de episodio se controla desde ProxyHD para no perder la URL
      // ni el progreso del episodio actual.
      url.searchParams.set("episodes", "0");
      url.searchParams.set("next", "0");
      url.searchParams.set("autonext", "0");
    }
    return url.toString();
  } catch {
    return sourceUrl;
  }
}

export function isBingeApiUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.origin === BINGEAPI_ORIGIN;
  } catch {
    return false;
  }
}
