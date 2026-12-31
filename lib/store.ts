import fs from "node:fs";
import path from "node:path";
import type { Title } from "./types";

export const DATA_DIR =
  process.env.PROXYHD_DATA_DIR || "/srv/webproxy-data/data/proxyhd";
const MEDIA_DIR = path.join(DATA_DIR, "media");
const CATALOG_FILE = path.join(DATA_DIR, "catalog.json");

let cache: Title[] | null = null;
let writeTimer: NodeJS.Timeout | null = null;

function ensureDir(dir = DATA_DIR) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
}

export function mediaDir(...parts: string[]): string {
  const dir = path.join(MEDIA_DIR, ...parts);
  ensureDir(dir);
  return dir;
}

function loadFile(): Title[] | null {
  try {
    if (!fs.existsSync(CATALOG_FILE)) return null;
    const parsed: unknown = JSON.parse(fs.readFileSync(CATALOG_FILE, "utf8"));
    if (!Array.isArray(parsed)) return null;
    return parsed as Title[];
  } catch {
    return null;
  }
}

export function saveCatalogNow(titles: Title[]): void {
  ensureDir();
  const tmp = `${CATALOG_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(titles, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, CATALOG_FILE);
}

export function scheduleSave(): void {
  if (writeTimer) return;
  writeTimer = setTimeout(() => {
    writeTimer = null;
    try {
      if (cache) saveCatalogNow(cache);
    } catch (error) {
      console.error("[proxyhd] no se pudo guardar el catálogo:", error);
    }
  }, 400);
  writeTimer.unref?.();
}

export function getCatalog(): Title[] {
  if (cache) return cache;
  const stored = loadFile();
  if (stored) {
    cache = stored;
    return cache;
  }
  cache = [];
  try {
    saveCatalogNow(cache);
  } catch {}
  return cache;
}

export function allTitles(): Title[] {
  return getCatalog();
}

export function findTitleBySlug(slug: string): Title | undefined {
  return getCatalog().find((item) => item.slug === slug);
}

export function findTitleByTmdbId(tmdbId: number, type?: "movie" | "tv"): Title | undefined {
  return getCatalog().find(
    (item) => item.tmdbId === tmdbId && (!type || item.type === type),
  );
}

export function findTitleByAnyId(value: string): Title | undefined {
  const numeric = Number(value);
  if (Number.isFinite(numeric)) {
    return getCatalog().find((item) => item.tmdbId === numeric || item.id === numeric);
  }
  return findTitleBySlug(value) || getCatalog().find((item) => item.slug === value);
}

export function upsertTitle(title: Title): Title {
  const list = getCatalog();
  const index = list.findIndex(
    (item) => item.id === title.id || (item.tmdbId === title.tmdbId && item.type === title.type),
  );
  if (index >= 0) {
    list[index] = { ...list[index], ...title, updatedAt: Date.now() };
    scheduleSave();
    return list[index];
  }
  list.push(title);
  scheduleSave();
  return title;
}

export function searchTitles(query: string): Title[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return getCatalog()
    .filter((item) => {
      const haystack = [
        item.title,
        item.originalTitle || "",
        ...item.genres.map((g) => g.name),
        ...item.cast.map((c) => c.name),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    })
    .sort((a, b) => b.rating - a.rating);
}

export function resolveSummarySlug(
  base: string,
  tmdbId: number,
  type: "movie" | "tv",
): string {
  const existing = findTitleByTmdbId(tmdbId, type);
  if (existing) return existing.slug;
  const conflict = getCatalog().some((item) => item.slug === base);
  return conflict ? `${base}-${tmdbId}` : base;
}

export function sortedTitles(sort: string): Title[] {
  const items = [...getCatalog()];
  if (sort === "popularity") items.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
  else if (sort === "year") items.sort((a, b) => b.year - a.year);
  else if (sort === "rating") items.sort((a, b) => b.rating - a.rating);
  else if (sort === "title") items.sort((a, b) => a.title.localeCompare(b.title, "es"));
  else items.sort((a, b) => (b.popularity || b.rating) - (a.popularity || a.rating));
  return items;
}

export function titleSummary(item: Title) {
  return {
    id: item.id,
    tmdbId: item.tmdbId,
    slug: item.slug,
    type: item.type,
    title: item.title,
    year: item.year,
    rating: item.rating,
    overview: item.overview,
    posterPath: item.posterPath || null,
    backdropPath: item.backdropPath || null,
    logoPath: item.logoPath || null,
    genres: item.genres,
    runtime: item.runtime,
    certification: item.certification,
    demo: item.demo,
  };
}

export function catalogStats() {
  const items = getCatalog();
  return {
    total: items.length,
    movies: items.filter((i) => i.type === "movie").length,
    series: items.filter((i) => i.type === "tv").length,
  };
}
