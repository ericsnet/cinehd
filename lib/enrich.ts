import { ensureCachedImage } from "./images";
import { allTitles, saveCatalogNow, upsertTitle } from "./store";
import type { Title } from "./types";

const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

interface ImdbSuggestion {
  id?: string;
  l?: string;
  y?: number;
  q?: string;
  i?: { imageUrl?: string };
}

async function fetchSuggestions(query: string): Promise<ImdbSuggestion[]> {
  const url = `https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(query)}.json`;
  const response = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(`imdb_${response.status}`);
  const data = (await response.json()) as { d?: ImdbSuggestion[] };
  return data.d || [];
}

function pickSuggestion(
  items: ImdbSuggestion[],
  title: Title,
): ImdbSuggestion | null {
  const isTv = title.type === "tv";
  const kindMatches = (item: ImdbSuggestion) => {
    const q = String(item.q || "").toLowerCase();
    if (isTv) return q.includes("tv") || q.includes("series") || q.includes("mini");
    return q.includes("feature") || q.includes("movie") || q === "";
  };
  const withImage = items.filter(
    (item) =>
      item.id?.startsWith("tt") &&
      item.i?.imageUrl &&
      kindMatches(item),
  );
  if (!withImage.length) return null;
  const exact = withImage.find((item) => Number(item.y) === title.year);
  if (exact) return exact;
  const near = withImage.find(
    (item) => Math.abs(Number(item.y || 0) - title.year) <= 1,
  );
  return near || withImage[0];
}

async function enrichTitle(title: Title): Promise<boolean> {
  if (title.posterPath && title.backdropPath) return false;
  const queries = [title.originalTitle, title.title].filter(
    (value, index, list): value is string => Boolean(value) && list.indexOf(value) === index,
  );
  for (const query of queries) {
    try {
      const suggestions = await fetchSuggestions(query);
      const picked = pickSuggestion(suggestions, title);
      if (picked?.i?.imageUrl) {
        const image = picked.i.imageUrl;
        upsertTitle({
          ...title,
          posterPath: image,
          backdropPath: image,
          updatedAt: Date.now(),
        });
        return true;
      }
    } catch (error) {
      console.error(`[proxyhd] IMDb «${query}»:`, error);
    }
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  return false;
}

export async function enrichCatalog(options: { prewarm?: boolean } = {}) {
  const items = allTitles().filter((title) => title.demo && (!title.posterPath || !title.backdropPath));
  let enriched = 0;
  for (const title of items) {
    const changed = await enrichTitle(title);
    if (changed) enriched += 1;
    await new Promise((resolve) => setTimeout(resolve, 80));
  }
  saveCatalogNow(allTitles());
  if (options.prewarm) {
    const withImages = allTitles().filter((title) => title.posterPath);
    let cursor = 0;
    const worker = async () => {
      while (cursor < withImages.length) {
        const title = withImages[cursor];
        cursor += 1;
        try {
          if (title.posterPath) {
            await ensureCachedImage(title.posterPath, 400, "webp");
            await ensureCachedImage(title.posterPath, 400, "avif");
          }
          if (title.backdropPath) {
            await ensureCachedImage(title.backdropPath, 1200, "webp");
          }
        } catch (error) {
          console.error(`[proxyhd] imagen de «${title.title}»:`, error);
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
  }
  return { total: items.length, enriched, catalog: allTitles().length };
}
