import type { Genre } from "./types";

export type CatalogKind = "movie" | "tv" | "anime";

export const MOVIE_GENRES: Genre[] = [
  { id: 28, name: "Acción" },
  { id: 12, name: "Aventura" },
  { id: 16, name: "Animación" },
  { id: 35, name: "Comedia" },
  { id: 80, name: "Crimen" },
  { id: 99, name: "Documental" },
  { id: 18, name: "Drama" },
  { id: 10751, name: "Familia" },
  { id: 14, name: "Fantasía" },
  { id: 36, name: "Historia" },
  { id: 27, name: "Terror" },
  { id: 10402, name: "Música" },
  { id: 9648, name: "Misterio" },
  { id: 10749, name: "Romance" },
  { id: 878, name: "Ciencia ficción" },
  { id: 53, name: "Suspense" },
  { id: 10752, name: "Guerra" },
  { id: 37, name: "Western" },
];

export const TV_GENRES: Genre[] = [
  { id: 10759, name: "Acción y aventura" },
  { id: 16, name: "Animación" },
  { id: 35, name: "Comedia" },
  { id: 80, name: "Crimen" },
  { id: 99, name: "Documental" },
  { id: 18, name: "Drama" },
  { id: 10751, name: "Familia" },
  { id: 10762, name: "Infantil" },
  { id: 9648, name: "Misterio" },
  { id: 10763, name: "Noticias" },
  { id: 10764, name: "Reality" },
  { id: 10765, name: "Ciencia ficción y fantasía" },
  { id: 10766, name: "Telenovela" },
  { id: 10767, name: "Talk show" },
  { id: 10768, name: "Guerra y política" },
  { id: 37, name: "Western" },
];

export const ANIME_GENRES: Genre[] = [
  { id: 16, name: "Animación" },
  { id: 10759, name: "Acción y aventura" },
  { id: 35, name: "Comedia" },
  { id: 18, name: "Drama" },
  { id: 14, name: "Fantasía" },
  { id: 10765, name: "Ciencia ficción y fantasía" },
  { id: 9648, name: "Misterio" },
  { id: 10749, name: "Romance" },
  { id: 10762, name: "Infantil" },
];

export function genresForCatalog(kind: CatalogKind): Genre[] {
  if (kind === "movie") return MOVIE_GENRES;
  if (kind === "anime") return ANIME_GENRES;
  return TV_GENRES;
}

export function catalogPath(kind: CatalogKind): string {
  if (kind === "movie") return "/peliculas";
  if (kind === "anime") return "/anime";
  return "/series";
}

export function isAnimeTitle(item: {
  genres?: Genre[];
  originalLanguage?: string;
  productionCountries?: string[];
}): boolean {
  const genres = item.genres || [];
  const hasAnimation = genres.some(
    (genre) => genre.id === 16 || /animaci[oó]n|animation/i.test(genre.name),
  );
  if (!hasAnimation) return false;
  const japaneseLanguage = String(item.originalLanguage || "").toLowerCase() === "ja";
  const japanCountry = (item.productionCountries || []).some((country) =>
    /^(jp|jap[oó]n|japan)$/i.test(String(country).trim()),
  );
  return japaneseLanguage || japanCountry;
}
