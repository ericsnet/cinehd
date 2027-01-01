import fs from "node:fs";
import crypto from "node:crypto";

const FEATURES_FILE =
  process.env.PROXYHD_FEATURES_FILE || "/srv/webproxy-data/data/user-features.json";

interface FeatureEntry {
  grantedAt?: string;
  expiresAt?: string;
}
interface FeaturesDb {
  features?: Record<string, Record<string, FeatureEntry>>;
  trials?: Record<string, Record<string, { until?: string; used?: boolean }>>;
}

export interface ProxyHdUser {
  username: string;
  role: string;
}

function canonicalUsername(raw: string): string {
  const value = String(raw || "local").trim();
  if (/^[a-z0-9][a-z0-9_.-]{0,63}$/.test(value) && value !== "." && value !== "..") return value;
  return `u-${crypto.createHash("sha256").update(value).digest("hex").slice(0, 40)}`;
}

export function userFromValues(rawUser: string | null | undefined, rawRole: string | null | undefined): ProxyHdUser {
  let raw = "local";
  try {
    raw = decodeURIComponent(rawUser || "local");
  } catch {
    raw = rawUser || "local";
  }
  return {
    username: canonicalUsername(raw),
    role: String(rawRole || "user").trim().toLowerCase(),
  };
}

export function userFromRequest(request: Request): ProxyHdUser {
  return userFromValues(request.headers.get("x-proxyhd-user"), request.headers.get("x-proxyhd-role"));
}

export function isCreator(user: ProxyHdUser): boolean {
  return user.role === "creator";
}

export function isAdminOrModerator(user: ProxyHdUser): boolean {
  return user.role === "admin" || user.role === "moderator";
}

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function readFeatures(): FeaturesDb {
  try {
    if (!fs.existsSync(FEATURES_FILE)) return {};
    const parsed: unknown = JSON.parse(fs.readFileSync(FEATURES_FILE, "utf8"));
    return parsed && typeof parsed === "object" ? (parsed as FeaturesDb) : {};
  } catch {
    return {};
  }
}

export function hasNoAds(user: ProxyHdUser): boolean {
  if (isCreator(user)) return true;
  const db = readFeatures();
  const entry = db.features?.[user.username]?.no_ads;
  if (!entry?.grantedAt) return false;
  if (!entry.expiresAt) return true;
  const until = new Date(entry.expiresAt).getTime();
  return Number.isFinite(until) && until > Date.now();
}

export function canUseBeamcube(user: ProxyHdUser): boolean {
  return hasNoAds(user);
}

// TV en directo: de momento solo puede verlo el creador.
export function canWatchLiveTv(user: ProxyHdUser): boolean {
  return isCreator(user);
}

// Los usuarios de pago y el creador no ven anuncios (sin popups). Admin y
// moderador tienen bloqueo parcial: 1 de cada 3 películas sin popups.
export function allowProviderPopups(user: ProxyHdUser, slug: string): boolean {
  if (hasNoAds(user)) return false;
  if (isAdminOrModerator(user)) {
    return hashString(`${user.username}:${slug}`) % 3 !== 0;
  }
  return true;
}

export function hasMovieFeature(user: ProxyHdUser, key: string): boolean {
  const db = readFeatures();
  const entry = db.features?.[user.username]?.[key];
  if (entry?.grantedAt) {
    if (!entry.expiresAt || new Date(entry.expiresAt).getTime() > Date.now()) return true;
  }
  const trial = db.trials?.[user.username]?.[key];
  if (trial?.until && new Date(trial.until).getTime() > Date.now()) return true;
  return false;
}

export function canMovieRight(
  user: ProxyHdUser,
  slug: string,
  action: "download" | "store",
): boolean {
  if (isCreator(user)) return true;
  const cleanSlug = String(slug || "").trim().slice(0, 160);
  if (!cleanSlug) return false;
  if (action === "download") {
    return (
      hasNoAds(user) ||
      hasMovieFeature(user, "movie_download_unlimited") ||
      hasMovieFeature(user, "movie_download_store_unlimited") ||
      hasMovieFeature(user, `movie_download:${cleanSlug}`)
    );
  }
  return (
    hasMovieFeature(user, "movie_store_unlimited") ||
    hasMovieFeature(user, "movie_download_store_unlimited") ||
    hasMovieFeature(user, `movie_store:${cleanSlug}`)
  );
}

export function canAccessStoredMovie(user: ProxyHdUser, slug: string): boolean {
  return isCreator(user) || canMovieRight(user, slug, "store");
}
