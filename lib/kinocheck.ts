const cache = new Map<string, { at: number; keys: string[] }>();
const TTL = 24 * 60 * 60 * 1000;

export async function kinocheckTrailerKeys(type: "movie" | "tv", tmdbId: number): Promise<string[]> {
  const cacheKey = `${type}:${tmdbId}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < TTL) return hit.keys;
  const endpoint = type === "tv" ? "shows" : "movies";
  try {
    const response = await fetch(
      `https://api.kinocheck.com/${endpoint}?tmdb_id=${tmdbId}&language=es&categories=Trailer,Teaser`,
      {
        headers: { Accept: "application/json", "User-Agent": "CineHD/1.0" },
        signal: AbortSignal.timeout(7000),
      },
    );
    if (!response.ok) return [];
    const data = (await response.json()) as {
      trailer?: { youtube_video_id?: string };
      videos?: Array<{ youtube_video_id?: string }>;
    };
    const keys: string[] = [];
    if (data.trailer?.youtube_video_id) keys.push(data.trailer.youtube_video_id);
    for (const video of data.videos || []) {
      if (video.youtube_video_id && !keys.includes(video.youtube_video_id)) {
        keys.push(video.youtube_video_id);
      }
    }
    cache.set(cacheKey, { at: Date.now(), keys });
    return keys;
  } catch {
    return [];
  }
}
