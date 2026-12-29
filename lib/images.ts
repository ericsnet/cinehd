import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { mediaDir } from "./store";

const WIDTHS = [240, 400, 600, 800, 1200] as const;
const REMOTE_BASE = "https://image.tmdb.org/t/p/original";
const ALLOWED_IMAGE_HOSTS = new Set([
  "image.tmdb.org",
  "media.themoviedb.org",
  "m.media-amazon.com",
]);
const inflight = new Map<string, Promise<Buffer>>();

function keyFor(imagePath: string): string {
  return crypto.createHash("sha1").update(imagePath).digest("hex").slice(0, 20);
}

export function imageKey(imagePath: string): string {
  return keyFor(imagePath);
}

function buildSourceUrl(imagePath: string, width: number): string | null {
  if (/^https?:\/\//i.test(imagePath)) {
    try {
      const url = new URL(imagePath);
      if (!ALLOWED_IMAGE_HOSTS.has(url.hostname)) return null;
      return `${url.origin}${url.pathname}`;
    } catch {
      return null;
    }
  }
  if (!imagePath.startsWith("/")) return null;
  let size = "original";
  if (width <= 300) size = "w342";
  else if (width <= 500) size = "w500";
  else if (width <= 780) size = "w780";
  else if (width <= 1200) size = "w1280";
  return `https://image.tmdb.org/t/p/${size}${imagePath}`;
}

async function fetchSource(url: string): Promise<Buffer> {
  const cached = inflight.get(url);
  if (cached) return cached;
  const promise = (async () => {
    const response = await fetch(url, {
      headers: { Accept: "image/*", "User-Agent": "Mozilla/5.0" },
      redirect: "manual",
      signal: AbortSignal.timeout(20000),
    });
    if (response.status >= 300 && response.status < 400) throw new Error("image_redirect");
    if (!response.ok) throw new Error(`image_${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  })();
  inflight.set(url, promise);
  try {
    return await promise;
  } finally {
    // Se mantiene un tiempo muy corto para peticiones concurrentes de la misma imagen.
    setTimeout(() => inflight.delete(url), 5000).unref?.();
  }
}

const MAX_IMAGE_FILES = 5000;

function evictOldImageFiles() {
  try {
    const root = mediaDir("images");
    if (!fs.existsSync(root)) return;
    const files: Array<{ file: string; mtime: number }> = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.isFile()) files.push({ file: full, mtime: fs.statSync(full).mtimeMs });
      }
    };
    walk(root);
    if (files.length < MAX_IMAGE_FILES) return;
    files.sort((a, b) => a.mtime - b.mtime);
    for (const item of files.slice(0, files.length - MAX_IMAGE_FILES + 1)) {
      try { fs.unlinkSync(item.file); } catch {}
    }
  } catch {}
}

export async function ensureCachedImage(
  imagePath: string,
  width: number,
  format: "webp" | "avif",
): Promise<string | null> {
  const key = keyFor(imagePath);
  const wanted = WIDTHS.reduce((best, current) =>
    Math.abs(current - width) < Math.abs(best - width) ? current : best,
  );
  const dir = mediaDir("images", key);
  const target = path.join(dir, `${wanted}.${format}`);
  if (fs.existsSync(target)) return target;
  const sourceUrl = buildSourceUrl(imagePath, wanted);
  if (!sourceUrl) return null;
  const targetInflightKey = `${key}:${wanted}:${format}`;
  const existing = inflight.get(targetInflightKey);
  if (existing) {
    try {
      await existing;
      return fs.existsSync(target) ? target : null;
    } catch {
      return null;
    }
  }
  const job = (async () => {
    const buffer = await fetchSource(sourceUrl);
    evictOldImageFiles();
    await sharp(buffer)
      .rotate()
      .resize({ width: wanted, withoutEnlargement: true })
      .toFormat(format, { quality: format === "avif" ? 52 : 76 })
      .toFile(target);
    return buffer;
  })();
  inflight.set(targetInflightKey, job);
  try {
    await job;
    return fs.existsSync(target) ? target : null;
  } catch (error) {
    console.error("[proxyhd] image cache error:", error);
    return null;
  } finally {
    inflight.delete(targetInflightKey);
  }
}

export function trailerFile(slug: string): string {
  return path.join(mediaDir("trailers"), `${slug}.mp4`);
}
