import type { HomePayload, HomeRow, Title } from "./types";
import {
  allTitles,
  findTitleBySlug,
  searchTitles,
  sortedTitles,
  titleSummary,
  upsertTitle,
} from "./store";
import {
  tmdbConfigured,
  tmdbHydrateTitle,
  tmdbRow,
  tmdbSearch,
} from "./tmdb";
import { slugify } from "./utils";

const ROW_IDS = ["trending", "popular", "top_rated", "upcoming"] as const;

function dedupe(items: Title[]): Title[] {
  const seen = new Set<string>();
  const out: Title[] = [];
  for (const item of items) {
    const key = `${item.type}:${item.tmdbId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function demoRow(row: string): Title[] {
  const items = allTitles();
  const movies = items.filter((item) => item.type === "movie");
  const series = items.filter((item) => item.type === "tv");
  if (row === "trending") {
    return dedupe([...series.slice(0, 6), ...movies.slice(0, 12)]).sort(
      (a, b) => b.rating - a.rating,
    );
  }
  if (row === "popular") {
    return dedupe([...movies, ...series]).sort(
      (a, b) => (b.voteCount || 0) - (a.voteCount || 0),
    );
  }
  if (row === "top_rated") {
    return dedupe([...movies, ...series]).sort((a, b) => b.rating - a.rating);
  }
  return dedupe([...movies].sort((a, b) => b.year - a.year).slice(0, 12).concat(series.slice(0, 6)));
}

const rowCache = new Map<string, { at: number; items: Title[] }>();
const ROW_TTL = 10 * 60 * 1000;
const searchCache = new Map<string, { at: number; items: Title[] }>();
const MAX_SEARCH_CACHE = 200;
const MAX_QUERY = 120;
const SEARCH_TTL = 5 * 60 * 1000;

export async function getRow(row: string): Promise<Title[]> {
  const valid = (ROW_IDS as readonly string[]).includes(row) ? row : "trending";
  const cached = rowCache.get(valid);
  if (cached && Date.now() - cached.at < ROW_TTL) return cached.items;
  if (tmdbConfigured()) {
    const remote = await tmdbRow(valid);
    if (remote.length) {
      rowCache.set(valid, { at: Date.now(), items: remote });
      return remote;
    }
  }
  // Sin TMDB solo se muestran títulos reales ya guardados en el catálogo.
  const saved = allTitles();
  if (valid === "trending") return saved.slice(0, 20);
  if (valid === "popular") return [...saved].sort((a, b) => (b.popularity || 0) - (a.popularity || 0)).slice(0, 20);
  if (valid === "top_rated") return [...saved].sort((a, b) => b.rating - a.rating).slice(0, 20);
  return [...saved].sort((a, b) => b.year - a.year).slice(0, 20);
}

export async function getHome(lang = "es"): Promise<HomePayload> {
  const [trending, popular, topRated, upcoming] = await Promise.all([
    getRow("trending"),
    getRow("popular"),
    getRow("top_rated"),
    getRow("upcoming"),
  ]);
  const rows: HomeRow[] = [
    { id: "trending", title: lang === "en" ? "Trending" : "Tendencias", items: trending },
    { id: "popular", title: lang === "en" ? "Popular" : "Populares", items: popular },
    { id: "top_rated", title: lang === "en" ? "Top rated" : "Mejor valoradas", items: topRated },
    { id: "upcoming", title: lang === "en" ? "Upcoming" : "Próximos estrenos", items: upcoming },
  ];
  const seenHeroes = new Set<string>();
  const heroPool = [...trending, ...popular, ...topRated]
    .filter((item) => item.backdropPath || item.demo)
    .filter((item) => {
      const key = `${item.type}-${item.id}`;
      if (seenHeroes.has(key)) return false;
      seenHeroes.add(key);
      return true;
    })
    .slice(0, 6);
  let heroes = heroPool.length ? heroPool : allTitles().slice(0, 6);
  if (tmdbConfigured()) {
    heroes = await Promise.all(
      heroes.map(async (item) => {
        try {
          return await tmdbHydrateTitle(item);
        } catch {
          return item;
        }
      }),
    );
  }
  const hero = heroes[0] || null;
  return { hero, heroes, rows, language: lang };
}

export async function getTitleBySlug(slug: string): Promise<Title | null> {
  let title = findTitleBySlug(slug);
  if (!title && tmdbConfigured()) {
    // Si aún no está en catálogo, permitimos resolver por id TMDB directo
    // en el slug (tmdb-123) para hidratación bajo demanda.
    const match = slug.match(/^tmdb-(?:movie|tv)-(\d+)$/);
    if (match) {
      const id = Number(match[1]);
      const existing = allTitles().find((item) => item.tmdbId === id);
      if (existing) title = existing;
    }
    if (!title) {
      // Títulos vistos desde fichas de personas o búsquedas antiguas pueden
      // no estar persistidos todavía: resolverlos por búsqueda y guardarlos.
      try {
        const query = slug.replace(/-\d{4}(?:-\d+)?$/, "").replace(/-/g, " ").trim();
        if (query) {
          const results = await tmdbSearch(query);
          title = results.find((item) => item.slug === slug) || undefined;
        }
      } catch (error) {
        console.error("[proxyhd] no se pudo resolver el slug:", slug, error);
      }
    }
  }
  if (!title) return null;
  try {
    title = await tmdbHydrateTitle(title);
  } catch (error) {
    console.error("[proxyhd] no se pudo hidratar el título:", slug, error);
  }
  return title;
}

export async function searchAll(query: string): Promise<Title[]> {
  const clean = query.trim().slice(0, MAX_QUERY);
  if (!clean) return [];
  const cacheKey = clean.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.at < SEARCH_TTL) return cached.items;
  if (tmdbConfigured()) {
    const remote = await tmdbSearch(clean);
    if (remote.length) {
      if (searchCache.size >= MAX_SEARCH_CACHE) {
        const oldestKey = searchCache.keys().next().value;
        if (oldestKey !== undefined) searchCache.delete(oldestKey);
      }
      searchCache.set(cacheKey, { at: Date.now(), items: remote });
      return remote;
    }
  }
  return searchTitles(clean);
}

function isAnimeTitle(item: Title): boolean {
  if (item.type !== "tv") return false;
  const hasAnimation = item.genres.some(
    (genre) => genre.id === 16 || /animaci[oó]n|animation/i.test(genre.name),
  );
  if (!hasAnimation) return false;
  const japaneseLanguage = String(item.originalLanguage || "").toLowerCase() === "ja";
  const japanCountry = (item.productionCountries || []).some((country) => /jap[oó]n|japan/i.test(country));
  return japaneseLanguage || japanCountry;
}

export async function browseTitles(options: {
  type?: string;
  genre?: string;
  year?: string;
  sort?: string;
  query?: string;
  anime?: boolean;
  page?: number;
  lang?: string;
}): Promise<{ items: ReturnType<typeof titleSummary>[]; page: number; totalPages: number }> {
  let items = sortedTitles(options.sort || "popularity");
  if (options.anime || options.type === "anime") {
    items = items.filter(isAnimeTitle);
  } else if (options.type === "movie" || options.type === "tv") {
    items = items.filter((item) => item.type === options.type);
  }
  if (options.genre) {
    const wanted = options.genre.toLowerCase();
    items = items.filter((item) =>
      item.genres.some(
        (genre) => String(genre.id) === wanted || genre.name.toLowerCase() === wanted,
      ),
    );
  }
  if (options.query) {
    const q = String(options.query).trim().toLowerCase();
    if (q) {
      items = items.filter((item) =>
        [item.title, item.originalTitle || "", item.overview || "", ...item.genres.map((genre) => genre.name)]
          .join(" ")
          .toLowerCase()
          .includes(q),
      );
    }
  }
  if (options.year) {
    const year = Number(options.year);
    if (Number.isFinite(year)) items = items.filter((item) => item.year === year);
  }
  const page = Math.max(1, Math.min(50, Number(options.page) || 1));
  const pageSize = 24;
  const start = (page - 1) * pageSize;
  const slice = items.slice(start, start + pageSize);
  return {
    items: slice.map(titleSummary),
    page,
    totalPages: Math.max(1, Math.ceil(items.length / pageSize)),
  };
}

export async function titleLabelToSlug(title: string, year?: number): Promise<string> {
  const existing = upsertTitle;
  void existing;
  return slugify(`${title}${year ? `-${year}` : ""}`);
}
