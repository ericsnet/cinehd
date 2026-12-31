import type { CastMember, Episode, Genre, MediaType, Season, Title, TitleSummary } from "./types";
import { allTitles, findTitleByTmdbId, resolveSummarySlug, sortedTitles, upsertTitle } from "./store";
import { MOVIE_GENRES, TV_GENRES } from "./catalog";
import { slugify } from "./utils";
import { kinocheckTrailerKeys } from "./kinocheck";

const API_BASE = "https://api.themoviedb.org/3";

export function tmdbToken(): string {
  return (
    process.env.TMDB_READ_TOKEN ||
    process.env.TMDB_BEARER_TOKEN ||
    process.env.TMDB_API_KEY ||
    ""
  ).trim();
}

export function tmdbConfigured(): boolean {
  return Boolean(tmdbToken());
}

interface TmdbRequestOptions {
  language?: string;
  signal?: AbortSignal;
}

async function tmdbGet<T>(
  endpoint: string,
  params: Record<string, string | number | undefined> = {},
  options: TmdbRequestOptions = {},
): Promise<T | null> {
  const token = tmdbToken();
  if (!token) return null;
  const url = new URL(`${API_BASE}${endpoint}`);
  url.searchParams.set("language", options.language || "es-ES");
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") url.searchParams.set(key, String(value));
  }
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token.length > 60) headers.Authorization = `Bearer ${token}`;
  else url.searchParams.set("api_key", token);
  try {
    const response = await fetch(url, {
      headers,
      cache: "no-store",
      signal: options.signal || AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      console.error("[proxyhd] TMDB error", response.status, endpoint);
      return null;
    }
    return (await response.json()) as T;
  } catch (error) {
    console.error("[proxyhd] TMDB request failed:", error);
    return null;
  }
}

const GENRE_NAMES: Record<number, string> = {
  12: "Aventura",
  14: "Fantasía",
  16: "Animación",
  18: "Drama",
  27: "Terror",
  28: "Acción",
  35: "Comedia",
  36: "Historia",
  37: "Western",
  53: "Suspense",
  80: "Crimen",
  99: "Documental",
  878: "Ciencia ficción",
  9648: "Misterio",
  10402: "Música",
  10749: "Romance",
  10751: "Familia",
  10752: "Guerra",
  10759: "Acción y aventura",
  10762: "Infantil",
  10763: "Noticias",
  10764: "Reality",
  10765: "Ciencia ficción y fantasía",
  10766: "Telenovela",
  10767: "Talk show",
  10768: "Guerra y política",
};

function fallbackGenres(ids?: number[]): Genre[] {
  return (ids || []).map((id) => ({ id, name: GENRE_NAMES[id] || `Género ${id}` }));
}

interface TmdbListItem {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  overview?: string;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  genre_ids?: number[];
  poster_path?: string | null;
  backdrop_path?: string | null;
  adult?: boolean;
  character?: string;
  original_language?: string;
  origin_country?: string[];
}

interface TmdbCredits {
  cast?: Array<{
    id: number;
    name?: string;
    character?: string;
    profile_path?: string | null;
  }>;
  crew?: Array<{
    id: number;
    name?: string;
    job?: string;
    department?: string;
  }>;
}

interface TmdbVideo {
  key?: string;
  site?: string;
  type?: string;
}

interface TmdbSeasonSummary {
  season_number: number;
  name?: string;
  episode_count?: number;
  air_date?: string;
  poster_path?: string | null;
}

interface TmdbEpisode {
  episode_number: number;
  season_number?: number;
  name?: string;
  overview?: string;
  runtime?: number;
  air_date?: string;
  still_path?: string | null;
}

interface TmdbTitleDetail extends TmdbListItem {
  title?: string;
  name?: string;
  external_ids?: { imdb_id?: string };
  imdb_id?: string;
  tagline?: string;
  runtime?: number;
  release_dates?: {
    results?: Array<{ iso_3166_1?: string; release_dates?: Array<{ certification?: string }> }>;
  };
  content_ratings?: { results?: Array<{ iso_3166_1?: string; rating?: string }> };
  genres?: Array<{ id: number; name: string }>;
  credits?: TmdbCredits;
  videos?: { results?: TmdbVideo[] };
  seasons?: TmdbSeasonSummary[];
  number_of_seasons?: number;
  number_of_episodes?: number;
  episode_run_time?: number[];
  last_air_date?: string;
  status?: string;
  networks?: Array<{ id: number; name: string }>;
  production_companies?: Array<{ id: number; name: string }>;
  production_countries?: Array<{ iso_3166_1?: string; name?: string }>;
  spoken_languages?: Array<{ english_name?: string; name?: string }>;
  budget?: number;
  revenue?: number;
  original_language?: string;
  homepage?: string;
  created_by?: Array<{ name?: string }>;
  belongs_to_collection?: { id: number; name: string; poster_path?: string | null; backdrop_path?: string | null } | null;
  images?: { logos?: Array<{ file_path?: string | null; iso_639_1?: string | null }> };
  "watch/providers"?: { results?: Record<string, { flatrate?: Array<{ provider_id: number; provider_name: string; logo_path?: string | null }>; rent?: Array<{ provider_id: number; provider_name: string; logo_path?: string | null }>; buy?: Array<{ provider_id: number; provider_name: string; logo_path?: string | null }> }> };
}

interface TmdbPersonDetail {
  id?: number;
  name?: string;
  profile_path?: string | null;
  combined_credits?: { cast?: TmdbListItem[] };
}

export interface PersonCredits {
  id: number;
  name: string;
  profilePath: string | null;
  titles: Title[];
}

function yearOf(item: TmdbListItem): number {
  const date = item.release_date || item.first_air_date || "";
  const parsed = Number(date.slice(0, 4));
  return Number.isFinite(parsed) && parsed > 1900 ? parsed : new Date().getFullYear();
}

function titleOf(item: TmdbListItem): string {
  return item.title || item.name || item.original_title || item.original_name || "Sin título";
}

function typeOf(item: TmdbListItem, fallback?: MediaType): MediaType {
  if (item.media_type === "tv" || item.media_type === "movie") return item.media_type;
  if (item.first_air_date || item.name) return "tv";
  return fallback || "movie";
}

function certificationFor(detail: TmdbTitleDetail): string | undefined {
  const releases = detail.release_dates?.results || [];
  const es = releases.find((r) => r.iso_3166_1 === "ES");
  const us = releases.find((r) => r.iso_3166_1 === "US");
  for (const bucket of [es, us, ...releases]) {
    const cert = bucket?.release_dates?.find((r) => r.certification)?.certification;
    if (cert) return cert;
  }
  const ratings = detail.content_ratings?.results || [];
  const esRating = ratings.find((r) => r.iso_3166_1 === "ES")?.rating;
  const usRating = ratings.find((r) => r.iso_3166_1 === "US")?.rating;
  return esRating || usRating || undefined;
}

function mapListItem(item: TmdbListItem, forcedType?: MediaType): Title {
  const type = typeOf(item, forcedType);
  const year = yearOf(item);
  const title = titleOf(item);
  const tmdbId = Number(item.id);
  const id = type === "movie" ? tmdbId : 1_000_000_000 + tmdbId;
  const now = Date.now();
  const slugBase = slugify(`${title}-${year}`) || `${type}-${tmdbId}`;
  return {
    id,
    tmdbId,
    slug: slugBase,
    type,
    title,
    originalTitle: item.original_title || item.original_name || undefined,
    overview: item.overview || "Sin sinopsis disponible.",
    year,
    releaseDate: item.release_date || item.first_air_date || undefined,
    rating: Number(item.vote_average || 0),
    voteCount: Number(item.vote_count || 0),
    popularity: Number(item.popularity || 0),
    genres: fallbackGenres(item.genre_ids),
    posterPath: item.poster_path || null,
    backdropPath: item.backdrop_path || null,
    logoPath: null,
    cast: [],
    originalLanguage: item.original_language || undefined,
    productionCountries: item.origin_country?.length ? item.origin_country : undefined,
    createdAt: now,
    updatedAt: now,
  };
}

function uniqueSlug(base: string, tmdbId: number, type: MediaType): string {
  const existing = sortedTitles("name").find((item) => item.slug === base);
  if (!existing || (existing.tmdbId === tmdbId && existing.type === type)) {
    const existingByTmdb = findTitleByTmdbId(tmdbId, type);
    return existingByTmdb?.slug || base;
  }
  return `${base}-${tmdbId}`;
}


function summaryOnly(item: TmdbListItem, forcedType?: MediaType): Title {
  const mapped = mapListItem(item, forcedType);
  const existing = findTitleByTmdbId(mapped.tmdbId, mapped.type);
  if (existing) {
    return {
      ...existing,
      title: mapped.title || existing.title,
      overview: mapped.overview || existing.overview,
      year: mapped.year,
      releaseDate: mapped.releaseDate || existing.releaseDate,
      rating: mapped.rating || existing.rating,
      voteCount: mapped.voteCount || existing.voteCount,
      popularity: mapped.popularity || existing.popularity,
      posterPath: existing.posterPath || mapped.posterPath,
      backdropPath: existing.backdropPath || mapped.backdropPath,
      originalLanguage: mapped.originalLanguage || existing.originalLanguage,
      productionCountries: existing.productionCountries?.length
        ? existing.productionCountries
        : mapped.productionCountries,
    };
  }
  mapped.slug = uniqueSlug(mapped.slug, mapped.tmdbId, mapped.type);
  return mapped;
}

function persistSummary(item: TmdbListItem, forcedType?: MediaType): Title {
  const mapped = mapListItem(item, forcedType);
  const existing = findTitleByTmdbId(mapped.tmdbId, mapped.type);
  if (existing) {
    const merged: Title = {
      ...existing,
      title: mapped.title || existing.title,
      overview: mapped.overview || existing.overview,
      year: mapped.year,
      releaseDate: mapped.releaseDate || existing.releaseDate,
      rating: mapped.rating || existing.rating,
      voteCount: mapped.voteCount || existing.voteCount,
      popularity: mapped.popularity || existing.popularity,
      genres: existing.genres.length ? existing.genres : mapped.genres,
      posterPath: existing.posterPath || mapped.posterPath,
      backdropPath: existing.backdropPath || mapped.backdropPath,
      originalLanguage: mapped.originalLanguage || existing.originalLanguage,
      productionCountries: existing.productionCountries?.length
        ? existing.productionCountries
        : mapped.productionCountries,
      updatedAt: Date.now(),
    };
    return upsertTitle(merged);
  }
  mapped.slug = uniqueSlug(mapped.slug, mapped.tmdbId, mapped.type);
  return upsertTitle(mapped);
}

export async function tmdbRow(row: string): Promise<Title[]> {
  if (!tmdbConfigured()) return [];
  let endpoints: Array<{ endpoint: string; forceType?: MediaType }> = [];
  if (row === "trending") {
    endpoints = [{ endpoint: "/trending/all/week" }];
  } else if (row === "popular") {
    endpoints = [{ endpoint: "/movie/popular", forceType: "movie" }, { endpoint: "/tv/popular", forceType: "tv" }];
  } else if (row === "top_rated") {
    endpoints = [{ endpoint: "/movie/top_rated", forceType: "movie" }, { endpoint: "/tv/top_rated", forceType: "tv" }];
  } else {
    endpoints = [
      { endpoint: "/movie/upcoming", forceType: "movie" },
      { endpoint: "/tv/on_the_air", forceType: "tv" },
    ];
  }
  const results: Title[] = [];
  for (const { endpoint, forceType } of endpoints) {
    const data = await tmdbGet<{ results?: TmdbListItem[] }>(endpoint, { page: 1 });
    for (const item of data?.results || []) {
      if (!item?.id) continue;
      const type = typeOf(item, forceType);
      if (type !== "movie" && type !== "tv") continue;
      if (!item.poster_path && !item.backdrop_path) continue;
      results.push(persistSummary(item, type));
    }
  }
  // Mezcla estable para no mostrar dos listas pegadas.
  const seen = new Set<number>();
  const out: Title[] = [];
  const max = Math.max(...endpoints.map(() => 20), 20);
  for (let i = 0; i < max; i += 1) {
    for (let j = 0; j < endpoints.length; j += 1) {
      const item = results[j * 20 + i] || results[j + i];
      if (item && !seen.has(item.id)) {
        seen.add(item.id);
        out.push(item);
      }
    }
  }
  for (const item of results) {
    if (!seen.has(item.id)) out.push(item);
  }
  return out.slice(0, 20);
}

const searchPersistKeys = new Set<string>();
const MAX_SEARCH_PERSIST = 250;

function searchSummary(item: TmdbListItem, type: MediaType): Title {
  const key = `${type}-${item.id}`;
  if (searchPersistKeys.size < MAX_SEARCH_PERSIST) searchPersistKeys.add(key);
  return persistSummary(item, type);
}

export async function tmdbSearch(query: string): Promise<Title[]> {
  if (!tmdbConfigured()) return [];
  const data = await tmdbGet<{ results?: TmdbListItem[] }>("/search/multi", {
    query,
    include_adult: "false",
    page: 1,
  });
  const out: Title[] = [];
  for (const item of data?.results || []) {
    if (!item?.id) continue;
    const type = typeOf(item);
    if (type !== "movie" && type !== "tv") continue;
    out.push(searchSummary(item, type));
  }
  return out.slice(0, 20);
}

export async function tmdbHydrateTitle(title: Title): Promise<Title> {
  if (!tmdbConfigured() || title.demo) return title;
  if (title.cast.length > 0 && title.imdbId && (title.type === "movie" || title.seasons) && title.trailerKey && title.trailerKeys?.length && title.status) {
    return title;
  }
  const isTv = title.type === "tv";
  const endpoint = isTv ? `/tv/${title.tmdbId}` : `/movie/${title.tmdbId}`;
  const detail = await tmdbGet<TmdbTitleDetail>(endpoint, {
    append_to_response: isTv
      ? "credits,content_ratings,videos,external_ids,images,watch/providers"
      : "credits,release_dates,videos,external_ids,images,watch/providers",
    include_image_language: "es,en,null",
  });
  if (!detail) return title;
  const cast: CastMember[] = (detail.credits?.cast || []).slice(0, 18).map((member) => ({
    id: member.id,
    name: member.name || "Desconocido",
    character: member.character || "",
    profilePath: member.profile_path || null,
  }));
  const seasons: Season[] | undefined = isTv
    ? (detail.seasons || [])
        .filter((season) => season.season_number > 0)
        .slice(0, 30)
        .map((season) => ({
          seasonNumber: season.season_number,
          name: season.name || `Temporada ${season.season_number}`,
          episodeCount: season.episode_count || 0,
          airDate: season.air_date || undefined,
          posterPath: season.poster_path || null,
          episodes: [],
        }))
    : undefined;
  const trailerVideos = (detail.videos?.results || []).filter(
    (video) => video.site === "YouTube" && video.key && ["Trailer", "Teaser"].includes(String(video.type || "")),
  );
  let externalKeys: string[] = [];
  try {
    externalKeys = await kinocheckTrailerKeys(title.type, title.tmdbId);
  } catch {}
  const allTrailerKeys = Array.from(new Set([
    ...externalKeys,
    ...trailerVideos.map((video) => video.key as string),
  ]));
  const trailer = trailerVideos[0] || (allTrailerKeys[0] ? { key: allTrailerKeys[0] } : undefined);
  const providerBuckets = detail["watch/providers"]?.results || {};
  const providerMap = new Map<number, { id: number; name: string; logoPath?: string | null }>();
  for (const region of ["ES", "US"]) {
    const bucket = providerBuckets[region];
    for (const provider of [...(bucket?.flatrate || []), ...(bucket?.rent || []), ...(bucket?.buy || [])]) {
      if (!providerMap.has(provider.provider_id)) {
        providerMap.set(provider.provider_id, {
          id: provider.provider_id,
          name: provider.provider_name,
          logoPath: provider.logo_path || null,
        });
      }
    }
  }
  const logos = detail.images?.logos || [];
  const logo = logos.find((item) => item.iso_639_1 === "es" && item.file_path)
    || logos.find((item) => item.iso_639_1 === "en" && item.file_path)
    || logos.find((item) => item.file_path);
  const crew = detail.credits?.crew || [];
  const directors = crew.filter((person) => person.job === "Director").map((person) => person.name).filter((name): name is string => Boolean(name));
  const writers = crew
    .filter((person) => ["Writer", "Screenplay", "Story"].includes(String(person.job || "")))
    .map((person) => person.name)
    .filter((name): name is string => Boolean(name));
  const merged: Title = {
    ...title,
    title: titleOf(detail) || title.title,
    overview: detail.overview || title.overview,
    tagline: detail.tagline || undefined,
    year: yearOf(detail) || title.year,
    runtime: detail.runtime || title.runtime,
    certification: certificationFor(detail) || title.certification,
    rating: Number(detail.vote_average || title.rating),
    voteCount: Number(detail.vote_count || title.voteCount || 0),
    popularity: Number(detail.popularity || title.popularity || 0),
    genres: detail.genres?.length
      ? detail.genres.map((genre) => ({ id: genre.id, name: genre.name }))
      : title.genres,
    posterPath: detail.poster_path || title.posterPath,
    backdropPath: detail.backdrop_path || title.backdropPath,
    logoPath: logo?.file_path || title.logoPath,
    cast,
    seasons,
    imdbId: detail.external_ids?.imdb_id || detail.imdb_id || title.imdbId,
    trailerSlug: trailer?.key ? title.slug : undefined,
    trailerKey: allTrailerKeys[0] || title.trailerKey,
    trailerKeys: allTrailerKeys.length ? allTrailerKeys : title.trailerKeys,
    status: detail.status || title.status,
    lastAirDate: detail.last_air_date || title.lastAirDate,
    numberOfSeasons: detail.number_of_seasons || title.numberOfSeasons,
    numberOfEpisodes: detail.number_of_episodes || title.numberOfEpisodes,
    episodeRuntime: detail.episode_run_time?.length ? detail.episode_run_time : title.episodeRuntime,
    networks: detail.networks?.length ? detail.networks : title.networks,
    productionCompanies: detail.production_companies?.length ? detail.production_companies : title.productionCompanies,
    productionCountries: detail.production_countries?.length
      ? detail.production_countries.map((country) => country.name || country.iso_3166_1 || "").filter(Boolean)
      : title.productionCountries,
    spokenLanguages: detail.spoken_languages?.length
      ? detail.spoken_languages.map((language) => language.english_name || language.name || "").filter(Boolean)
      : title.spokenLanguages,
    budget: detail.budget || title.budget,
    revenue: detail.revenue || title.revenue,
    originalLanguage: detail.original_language || title.originalLanguage,
    homepage: detail.homepage || title.homepage,
    createdBy: detail.created_by?.length
      ? detail.created_by.map((person) => person.name || "").filter(Boolean)
      : title.createdBy,
    directors: directors.length ? directors : title.directors,
    writers: writers.length ? writers : title.writers,
    watchProviders: providerMap.size ? Array.from(providerMap.values()).slice(0, 12) : title.watchProviders,
    collection: detail.belongs_to_collection
      ? {
          id: detail.belongs_to_collection.id,
          name: detail.belongs_to_collection.name,
          posterPath: detail.belongs_to_collection.poster_path || null,
          backdropPath: detail.belongs_to_collection.backdrop_path || null,
        }
      : title.collection,
    updatedAt: Date.now(),
  };
  return upsertTitle(merged);
}

export async function tmdbSeasonEpisodes(
  title: Title,
  seasonNumber: number,
): Promise<Episode[]> {
  if (!tmdbConfigured() || title.demo) return [];
  const data = await tmdbGet<{ episodes?: TmdbEpisode[] }>(
    `/tv/${title.tmdbId}/season/${seasonNumber}`,
  );
  return (data?.episodes || []).map((episode) => ({
    episodeNumber: episode.episode_number,
    seasonNumber: episode.season_number || seasonNumber,
    name: episode.name || `Episodio ${episode.episode_number}`,
    overview: episode.overview || "Sin sinopsis disponible.",
    runtime: episode.runtime || undefined,
    airDate: episode.air_date || undefined,
    stillPath: episode.still_path || null,
  }));
}

export async function tmdbPerson(personId: number): Promise<PersonCredits | null> {
  if (!tmdbConfigured()) return null;
  const data = await tmdbGet<TmdbPersonDetail>(`/person/${personId}`, {
    append_to_response: "combined_credits",
  });
  if (!data || !data.id) return null;
  const seen = new Set<string>();
  const titles: Title[] = [];
  for (const credit of data.combined_credits?.cast || []) {
    if (!credit?.id || credit.adult) continue;
    const type: MediaType =
      credit.media_type === "tv"
        ? "tv"
        : credit.media_type === "movie"
          ? "movie"
          : typeOf(credit);
    if (type !== "movie" && type !== "tv") continue;
    const key = `${type}-${credit.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const title = persistSummary({ ...credit, media_type: type }, type);
    titles.push(title);
  }
  // Conservar también títulos locales que ya tuvieran a esta persona en el reparto.
  const localTitles = allTitles().filter((title) =>
    (title.cast || []).some((member) => member.id === personId),
  );
  for (const title of localTitles) {
    const key = `${title.type}-${title.tmdbId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    titles.push(title);
  }
  titles.sort(
    (a, b) =>
      Number(b.year || 0) - Number(a.year || 0) ||
      Number(b.popularity || 0) - Number(a.popularity || 0) ||
      a.title.localeCompare(b.title),
  );
  const localCast = localTitles
    .flatMap((title) => title.cast || [])
    .find((member) => member.id === personId);
  return {
    id: personId,
    name: data.name || localCast?.name || "Desconocido",
    profilePath: data.profile_path || localCast?.profilePath || null,
    titles,
  };
}

const BROWSE_SORTS = new Set(["popularity", "rating", "year"]);
const BROWSE_TTL = 10 * 60 * 1000;
const MAX_BROWSE_CACHE = 300;
const browseCache = new Map<string, { at: number; data: { items: TitleSummary[]; totalPages: number } }>();
const ANIME_MOVIE_GENRE_IDS = new Set(MOVIE_GENRES.map((genre) => genre.id));
const ANIME_TV_GENRE_IDS = new Set(TV_GENRES.map((genre) => genre.id));

function browseSortParam(sort: string, type: MediaType): string {
  if (sort === "rating") return "vote_average.desc";
  if (sort === "year") return type === "movie" ? "primary_release_date.desc" : "first_air_date.desc";
  return "popularity.desc";
}

function summaryForBrowse(item: TmdbListItem, type: MediaType): TitleSummary {
  const year = yearOf(item);
  const title = titleOf(item);
  const tmdbId = Number(item.id);
  const base = slugify(`${title}-${year}`) || `${type}-${tmdbId}`;
  return {
    id: type === "movie" ? tmdbId : 1_000_000_000 + tmdbId,
    tmdbId,
    slug: resolveSummarySlug(base, tmdbId, type),
    type,
    title,
    year,
    rating: Number(item.vote_average || 0),
    overview: item.overview || "Sin sinopsis disponible.",
    posterPath: item.poster_path || null,
    backdropPath: item.backdrop_path || null,
    logoPath: null,
    genres: fallbackGenres(item.genre_ids),
  };
}

function isJapaneseAnimation(item: TmdbListItem): boolean {
  return (
    (item.genre_ids || []).includes(16) &&
    String(item.original_language || "").toLowerCase() === "ja"
  );
}

async function fetchBrowseList(
  type: MediaType,
  options: { page: number; sort: string; genre?: string; query?: string; anime: boolean },
): Promise<{ items: TitleSummary[]; totalPages: number } | null> {
  if (options.query) {
    const endpoint = type === "movie" ? "/search/movie" : "/search/tv";
    const data = await tmdbGet<{ results?: TmdbListItem[]; total_pages?: number }>(endpoint, {
      query: options.query,
      page: options.page,
      include_adult: "false",
    });
    if (!data) return null;
    let results = (data.results || []).filter(
      (item) => item?.id && (item.poster_path || item.backdrop_path),
    );
    if (options.anime) results = results.filter(isJapaneseAnimation);
    const genreId = Number(options.genre || 0);
    if (genreId) {
      results = results.filter((item) => (item.genre_ids || []).includes(genreId));
    }
    return {
      items: results.map((item) => summaryForBrowse(item, type)),
      totalPages: Math.min(500, Math.max(1, Number(data.total_pages) || 1)),
    };
  }
  const params: Record<string, string | number | undefined> = {
    page: options.page,
    sort_by: browseSortParam(options.sort, type),
    include_adult: "false",
  };
  if (options.sort === "rating") params["vote_count.gte"] = 200;
  const genreIds: number[] = [];
  if (options.anime) genreIds.push(16);
  const selectedGenre = Number(options.genre || 0);
  if (selectedGenre) {
    const valid =
      type === "movie"
        ? ANIME_MOVIE_GENRE_IDS.has(selectedGenre)
        : ANIME_TV_GENRE_IDS.has(selectedGenre);
    if (valid && !genreIds.includes(selectedGenre)) genreIds.push(selectedGenre);
  }
  if (genreIds.length) params.with_genres = genreIds.join(",");
  if (options.anime) params.with_original_language = "ja";
  const endpoint = type === "movie" ? "/discover/movie" : "/discover/tv";
  const data = await tmdbGet<{ results?: TmdbListItem[]; total_pages?: number }>(endpoint, params);
  if (!data) return null;
  const items = (data.results || [])
    .filter((item) => item?.id && (item.poster_path || item.backdrop_path))
    .map((item) => summaryForBrowse(item, type));
  return { items, totalPages: Math.min(500, Math.max(1, Number(data.total_pages) || 1)) };
}

export async function tmdbBrowse(options: {
  kind: "movie" | "tv" | "anime";
  genre?: string;
  sort?: string;
  query?: string;
  page?: number;
}): Promise<{ items: TitleSummary[]; page: number; totalPages: number } | null> {
  if (!tmdbConfigured()) return null;
  const page = Math.max(1, Math.min(500, Number(options.page) || 1));
  const sort = BROWSE_SORTS.has(String(options.sort)) ? String(options.sort) : "popularity";
  const query = String(options.query || "").trim().slice(0, 120);
  const genre = String(options.genre || "").trim() || undefined;
  const kind = options.kind;
  const cacheKey = `${kind}|${genre || ""}|${sort}|${query.toLowerCase()}|${page}`;
  const cached = browseCache.get(cacheKey);
  if (cached && Date.now() - cached.at < BROWSE_TTL) {
    return { ...cached.data, page };
  }

  let items: TitleSummary[] = [];
  let totalPages = 1;
  if (kind === "anime") {
    const [movies, series] = await Promise.all([
      fetchBrowseList("movie", { page, sort, genre, query, anime: true }),
      fetchBrowseList("tv", { page, sort, genre, query, anime: true }),
    ]);
    if (!movies && !series) return null;
    const movieItems = movies?.items || [];
    const tvItems = series?.items || [];
    const max = Math.max(movieItems.length, tvItems.length);
    for (let index = 0; index < max; index += 1) {
      if (movieItems[index]) items.push(movieItems[index]);
      if (tvItems[index]) items.push(tvItems[index]);
    }
    totalPages = Math.max(movies?.totalPages || 1, series?.totalPages || 1);
  } else {
    const result = await fetchBrowseList(kind, { page, sort, genre, query, anime: false });
    if (!result) return null;
    items = result.items;
    totalPages = result.totalPages;
  }

  const data = { items, totalPages };
  if (browseCache.size >= MAX_BROWSE_CACHE) {
    const oldest = browseCache.keys().next().value;
    if (oldest !== undefined) browseCache.delete(oldest);
  }
  browseCache.set(cacheKey, { at: Date.now(), data });
  return { ...data, page };
}

export function tmdbMissing(): boolean {
  return !tmdbConfigured();
}
