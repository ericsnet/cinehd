import type { Title } from "./types";
import type { TrailerSource } from "./trailersShared";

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
): number {
  const name = String(item.title || "");
  const normalized = normalize(name);
  if (!normalized || !item.id) return -1;
  const duration = Number(item.duration) || 0;
  if (duration < 15 || duration > 600) return -1;
  if (!/trailer|teaser|avance/i.test(name)) return -1;
  if (/reaccion|reaction|review|analisis|escena|clip|entrevista|interview|making|featurette|gameplay|parodia|fan ?made|resumen|recap/i.test(normalized)) {
    return -1;
  }
  const titleNorm = normalize(title);
  const tokens = titleNorm.split(" ").filter((token) => token.length > 2);
  const matched = tokens.filter((token) => normalized.includes(token)).length;
  if (tokens.length && matched / tokens.length < 0.5) return -1;
  let score = tokens.length ? (matched / tokens.length) * 10 : 0;
  if (year && name.includes(String(year))) score += 3;
  const isSpanish = /espanol|castellano|\bes\b/i.test(normalized);
  const isEnglish = /ingles|english|\ben\b/i.test(normalized);
  if (language === "es") {
    if (isSpanish) score += 8;
    else if (isEnglish) score -= 2;
    else score += 1;
  } else if (isEnglish) {
    score += 6;
  } else if (isSpanish) {
    score -= 1;
  }
  if (/\bhd\b|1080|4k/i.test(name)) score += 1;
  return score;
}

async function searchDailymotion(
  query: string,
  title: string,
  year: number,
  language: "es" | "en",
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
      .map((item) => ({ item, score: scoreCandidate(item, title, year, language) }))
      .filter((entry) => entry.score >= 5 && entry.item.id)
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
  push(await searchDailymotion(`${cleanTitle}${year} trailer español`, title.title, title.year, "es"));
  push(await searchDailymotion(`${cleanTitle}${year} tráiler castellano`, title.title, title.year, "es"));
  if (!trailers.length) {
    push(await searchDailymotion(`${cleanTitle}${year} trailer`, title.title, title.year, "en"));
  }

  // Respaldo: YouTube (TMDB / KinoCheck) solo si no hay Dailymotion.
  if (!trailers.length) {
    const youtubeKeys = title.trailerKeys?.length
      ? title.trailerKeys
      : title.trailerKey
        ? [title.trailerKey]
        : [];
    for (const id of youtubeKeys) {
      if (!id) continue;
      push([{ provider: "youtube", id, lang: "es" }]);
    }
  }

  if (cache.size >= 600) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), trailers });
  return trailers;
}
