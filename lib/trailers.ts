import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Title } from "./types";
import type { TrailerSource } from "./trailersShared";
import { rewriteLivePlaylist } from "./live";

const execFileAsync = promisify(execFile);

const DAY_MS = 24 * 60 * 60 * 1000;
const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const cache = new Map<string, { at: number; trailers: TrailerSource[] }>();

interface DailymotionVideo {
  id?: string;
  title?: string;
  duration?: number;
  thumbnail_480_url?: string;
}

function normalize(value: string): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreCandidate(
  item: DailymotionVideo,
  title: string,
  year: number,
  language: "es" | "en",
  isTv: boolean,
): number {
  const name = String(item.title || "");
  const normalized = normalize(name);
  if (!normalized || !item.id) return -1;
  const duration = Number(item.duration) || 0;
  if (duration < 15 || duration > 600) return -1;
  if (!/trailer|teaser|avance/i.test(name)) return -1;
  if (
    /reaccion|reaction|review|analisis|escena|clip|entrevista|interview|making|featurette|gameplay|parodia|fan ?made|fan ?film|resumen|recap|lego|videojuego|video ?game|walkthrough|ps[45]|playstation|xbox|nintendo|kinect|wii|\bdlc\b|minecraft|roblox|fortnite|multijugador|trailer del juego|game trailer|doblador|rumor|filtrado|concept trailer/i.test(
      normalized,
    )
  ) {
    return -1;
  }
  const titleNorm = normalize(title);
  const tokens = titleNorm.split(" ").filter((token) => token.length > 2);
  const matched = tokens.filter((token) => normalized.includes(token)).length;
  if (tokens.length && matched / tokens.length < 0.5) return -1;
  let score = tokens.length ? (matched / tokens.length) * 10 : 0;
  const candidateYear = /\b(19|20)\d{2}\b/.exec(name)?.[0];
  if (year) {
    if (candidateYear === String(year)) score += 12;
    else if (candidateYear && Number(candidateYear) !== year) score -= 12;
  }
  const isSpanish = /espanol|castellano|\bes\b/i.test(normalized);
  const isEnglish = /ingles|english|\ben\b/i.test(normalized);
  if (language === "es") {
    if (isSpanish) score += 5;
    else if (isEnglish) score -= 1;
    else score += 1;
  } else if (isEnglish) {
    score += 5;
  } else if (isSpanish) {
    score -= 1;
  }
  if (isTv) {
    if (/serie|temporada|season|hbo|netflix|disney|prime video|apple tv|teaser/i.test(normalized)) score += 5;
    if (/pelicula|\bfilm\b/i.test(normalized)) score -= 4;
  }
  if (/\boficial\b|official/i.test(normalized)) score += 2;
  if (/\bhd\b|1080|4k/i.test(name)) score += 1;
  return score;
}

async function searchDailymotion(
  query: string,
  title: string,
  year: number,
  language: "es" | "en",
  isTv: boolean,
): Promise<TrailerSource[]> {
  try {
    const params = new URLSearchParams({
      search: query,
      fields: "id,title,duration,thumbnail_480_url",
      limit: "20",
    });
    const response = await fetch(`https://api.dailymotion.com/videos?${params.toString()}`, {
      headers: { Accept: "application/json", "User-Agent": UA },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!response.ok) return [];
    const data = (await response.json()) as { list?: DailymotionVideo[] };
    const ranked = (data.list || [])
      .map((item) => ({ item, score: scoreCandidate(item, title, year, language, isTv) }))
      .filter((entry) => entry.score >= 6 && entry.item.id)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);
    return ranked.map(({ item }) => ({
      provider: "dailymotion" as const,
      id: String(item.id),
      lang: language,
      title: item.title,
      thumbnail: item.thumbnail_480_url,
    }));
  } catch {
    return [];
  }
}

export async function findTrailers(title: Title): Promise<TrailerSource[]> {
  const key = `${title.type}:${title.tmdbId}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < DAY_MS) return hit.trailers;

  const seen = new Set<string>();
  const trailers: TrailerSource[] = [];
  const push = (list: TrailerSource[]) => {
    for (const trailer of list) {
      const dedupe = `${trailer.provider}:${trailer.id}`;
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      trailers.push(trailer);
    }
  };

  const cleanTitle = title.title.replace(/[()[\]]/g, " ").replace(/\s+/g, " ").trim();
  const year = title.year ? ` ${title.year}` : "";
  const isTv = title.type === "tv";
  const mediaWord = isTv ? "serie " : "";
  push(
    await searchDailymotion(
      `${cleanTitle}${year} ${mediaWord}trailer español`,
      title.title,
      title.year,
      "es",
      isTv,
    ),
  );
  push(
    await searchDailymotion(
      `${cleanTitle}${year} tráiler oficial`,
      title.title,
      title.year,
      "es",
      isTv,
    ),
  );
  if (!trailers.length) {
    push(
      await searchDailymotion(
        `${cleanTitle}${year} ${mediaWord}trailer`,
        title.title,
        title.year,
        "en",
        isTv,
      ),
    );
  }

  // Respaldo: YouTube (TMDB / KinoCheck), siempre después de Dailymotion.
  const youtubeKeys = title.trailerKeys?.length
    ? title.trailerKeys
    : title.trailerKey
      ? [title.trailerKey]
      : [];
  for (const id of youtubeKeys) {
    if (!id) continue;
    push([{ provider: "youtube", id, lang: "es" }]);
  }

  if (cache.size >= 600) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), trailers });
  return trailers;
}

const manifestCache = new Map<string, { at: number; url: string }>();
const MANIFEST_TTL = 5 * 60 * 1000;

export async function dailymotionManifest(id: string): Promise<string | null> {
  const clean = String(id || "").replace(/[^a-zA-Z0-9]/g, "");
  if (!clean) return null;
  const hit = manifestCache.get(clean);
  if (hit && Date.now() - hit.at < MANIFEST_TTL) return hit.url;
  try {
    const response = await fetch(
      `https://www.dailymotion.com/player/metadata/video/${encodeURIComponent(clean)}`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": UA,
          Referer: "https://www.dailymotion.com/",
          Origin: "https://www.dailymotion.com",
        },
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as {
      qualities?: Record<string, Array<{ url?: string; type?: string }>>;
    };
    const candidates = Object.values(data.qualities || {}).flat();
    const stream = candidates.find(
      (item) => item?.url && /mpegurl|m3u8/i.test(`${item.type || ""} ${item.url}`),
    );
    const url = stream?.url ? String(stream.url) : "";
    if (!url) return null;
    if (manifestCache.size >= 300) {
      const oldest = manifestCache.keys().next().value;
      if (oldest !== undefined) manifestCache.delete(oldest);
    }
    manifestCache.set(clean, { at: Date.now(), url });
    return url;
  } catch {
    return null;
  }
}

const masterCache = new Map<string, { at: number; url: string; text: string }>();

async function curlText(url: string): Promise<string> {
  const args = [
    "-sS",
    "-L",
    "--max-time",
    "15",
    "-A",
    UA,
    "-H",
    "Accept: */*",
    "-H",
    "Referer: https://geo.dailymotion.com/",
    "-H",
    "Origin: https://geo.dailymotion.com",
    "-H",
    "Sec-Fetch-Dest: empty",
    "-H",
    "Sec-Fetch-Mode: cors",
    "-H",
    "Sec-Fetch-Site: cross-site",
    url,
  ];
  const { stdout } = await execFileAsync("curl", args, { maxBuffer: 4 * 1024 * 1024 });
  return String(stdout || "");
}

export async function dailymotionMasterPlaylist(
  id: string,
  basePath: string,
  proxyPath = "/api/trailer/proxy",
): Promise<string | null> {
  const manifestUrl = await dailymotionManifest(id);
  if (!manifestUrl) return null;
  let cached = masterCache.get(id);
  if (!cached || cached.url !== manifestUrl || Date.now() - cached.at > MANIFEST_TTL) {
    try {
      const text = await curlText(manifestUrl);
      if (!text.includes("#EXTM3U")) return null;
      if (masterCache.size >= 200) {
        const oldest = masterCache.keys().next().value;
        if (oldest !== undefined) masterCache.delete(oldest);
      }
      cached = { at: Date.now(), url: manifestUrl, text };
      masterCache.set(id, cached);
    } catch {
      return null;
    }
  }
  return rewriteLivePlaylist(cached.text, cached.url, basePath, proxyPath);
}
