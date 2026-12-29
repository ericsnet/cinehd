export type MediaType = "movie" | "tv";

export interface Genre {
  id: number;
  name: string;
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profilePath?: string | null;
}

export interface Episode {
  episodeNumber: number;
  seasonNumber: number;
  name: string;
  overview: string;
  runtime?: number;
  airDate?: string;
  stillPath?: string | null;
}

export interface Season {
  seasonNumber: number;
  name: string;
  episodeCount: number;
  airDate?: string;
  posterPath?: string | null;
  episodes: Episode[];
}

export interface Title {
  id: number;
  tmdbId: number;
  imdbId?: string;
  slug: string;
  type: MediaType;
  title: string;
  originalTitle?: string;
  overview: string;
  tagline?: string;
  year: number;
  releaseDate?: string;
  runtime?: number;
  certification?: string;
  rating: number;
  voteCount?: number;
  popularity?: number;
  genres: Genre[];
  posterPath?: string | null;
  backdropPath?: string | null;
  logoPath?: string | null;
  cast: CastMember[];
  seasons?: Season[];
  trailerSlug?: string;
  trailerKey?: string;
  createdAt: number;
  updatedAt: number;
  demo?: boolean;
}

export interface HomeRow {
  id: string;
  title: string;
  items: Title[];
}

export interface HomePayload {
  hero: Title | null;
  heroes?: Title[];
  rows: HomeRow[];
  language: string;
}

export interface FileStatus {
  local: boolean;
  quality: string | null;
  langs: string[];
  subs: string[];
  downloading: boolean;
}

export interface SourceItem {
  source: string;
  kind: string;
  url: string;
  score?: number;
  language?: string;
}

export interface TitleSummary {
  id: number;
  tmdbId: number;
  slug: string;
  type: MediaType;
  title: string;
  year: number;
  rating: number;
  overview: string;
  posterPath?: string | null;
  backdropPath?: string | null;
  genres: Genre[];
  runtime?: number;
  certification?: string;
  demo?: boolean;
}
