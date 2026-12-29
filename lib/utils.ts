export const BASE_PATH = "/peliculas";

export function apiUrl(path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${BASE_PATH}${clean}`;
}

export function mediaUrl(
  imagePath: string | null | undefined,
  kind: "poster" | "backdrop" | "profile" | "still" | "logo",
  width: number,
  format: "webp" | "avif" = "webp",
  seed?: string,
): string {
  if (!imagePath) {
    const params = new URLSearchParams({
      kind,
      w: String(width),
      seed: seed || "proxyhd",
    });
    return apiUrl(`/api/placeholder?${params.toString()}`);
  }
  const params = new URLSearchParams({
    p: imagePath,
    k: kind,
    w: String(width),
    f: format,
  });
  return apiUrl(`/api/img?${params.toString()}`);
}

export function imgSrcSet(
  imagePath: string | null | undefined,
  kind: "poster" | "backdrop" | "profile" | "still" | "logo",
  widths: number[],
  format: "webp" | "avif" = "webp",
  seed?: string,
): string {
  return widths
    .map((w) => `${mediaUrl(imagePath, kind, w, format, seed)} ${w}w`)
    .join(", ");
}

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70);
}

export function formatRuntime(minutes?: number | null): string {
  if (!minutes || minutes <= 0) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return `${h} h ${m} min`;
}

export function ratingText(rating?: number | null): string {
  if (!rating) return "—";
  return rating.toFixed(1);
}

export function sourceStatus(score?: number | null): "green" | "amber" | "gray" {
  if ((score ?? 0) >= 60) return "green";
  if ((score ?? 0) >= 30) return "amber";
  return "gray";
}

export function localizeNumber(value: string, lang: string): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  return new Intl.NumberFormat(lang === "en" ? "en-US" : "es-ES").format(n);
}

export function formatRating(value: unknown): string {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n.toFixed(1) : "—";
}
