import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { beamcubePlaySource, BEAMCUBE_UA } from "./beamcube";
import { DATA_DIR } from "./store";
import type { Title } from "./types";


const MAX_HLS_SEGMENTS = 5000;
const MAX_HLS_SEGMENT_BYTES = 64 * 1024 * 1024;
const MAX_HLS_TOTAL_BYTES = 4 * 1024 * 1024 * 1024;

function isPrivateHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80")) return true;
  const parts = host.split(".").map(Number);
  if (parts.length === 4 && parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) {
    const [a, b] = parts;
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  return false;
}

function safeMediaUrl(input: string, base?: string): string {
  const url = base ? new URL(input, base) : new URL(input);
  if (url.protocol !== "https:") throw new Error("hls_url_protocol");
  if (isPrivateHostname(url.hostname)) throw new Error("hls_url_private");
  return url.toString();
}

async function mediaFetch(input: string, headers: HeadersInit, timeoutMs: number): Promise<Response> {
  let url = safeMediaUrl(input);
  for (let i = 0; i < 5; i += 1) {
    const response = await fetch(url, { headers, redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error("hls_redirect_missing");
      url = safeMediaUrl(location, url);
      continue;
    }
    return response;
  }
  throw new Error("hls_too_many_redirects");
}

const STORED_DIR = path.join(DATA_DIR, "stored");
const TMP_DIR = path.join(STORED_DIR, ".tmp");
const MIN_FREE_BYTES = 1024 * 1024 * 1024;

export interface StoredMovie {
  slug: string;
  tmdbId: number;
  type: string;
  title: string;
  year: number;
  overview: string;
  genres: Array<{ id: number; name: string }>;
  cast: Array<{ id: number; name: string; character: string }>;
  posterPath?: string | null;
  backdropPath?: string | null;
  file: string;
  size: number;
  subtitles: string | null;
  source: string;
  createdAt: number;
  updatedAt: number;
}

export type StorageJobStatus =
  | "queued"
  | "downloading"
  | "processing"
  | "done"
  | "paused"
  | "error";

export interface StorageJob {
  id: string;
  slug: string;
  title: string;
  status: StorageJobStatus;
  bytes: number;
  total: number;
  progress: number;
  message: string;
  error: string;
  createdAt: number;
  updatedAt: number;
  finishedAt?: number;
}

interface JobGlobal {
  __proxyhdStorageJobs?: Map<string, StorageJob>;
}
const jobGlobal = globalThis as JobGlobal;
if (!jobGlobal.__proxyhdStorageJobs) jobGlobal.__proxyhdStorageJobs = new Map();
const jobs = jobGlobal.__proxyhdStorageJobs;
const MAX_STORAGE_JOBS = 200;
function trimJobs() {
  while (jobs.size > MAX_STORAGE_JOBS) {
    const oldest = jobs.keys().next().value;
    if (oldest === undefined) break;
    jobs.delete(oldest);
  }
}

function ensureDirs(): void {
  fs.mkdirSync(STORED_DIR, { recursive: true, mode: 0o700 });
  fs.mkdirSync(TMP_DIR, { recursive: true, mode: 0o700 });
}

const TMP_MAX_AGE = 2 * 60 * 60 * 1000;

function cleanupStaleTmp(): void {
  try {
    if (!fs.existsSync(TMP_DIR)) return;
    const now = Date.now();
    for (const name of fs.readdirSync(TMP_DIR)) {
      const target = path.join(TMP_DIR, name);
      try {
        const stat = fs.lstatSync(target);
        if (now - stat.mtimeMs > TMP_MAX_AGE) {
          fs.rmSync(target, { recursive: true, force: true });
        }
      } catch {}
    }
  } catch {}
}

function safeSlug(slug: string): string {
  return String(slug || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "")
    .slice(0, 160);
}

export function storedVideoPath(slug: string): string {
  return path.join(STORED_DIR, `${safeSlug(slug)}.mp4`);
}

export function storedMetaPath(slug: string): string {
  return path.join(STORED_DIR, `${safeSlug(slug)}.json`);
}

export function storedSubtitlePath(slug: string): string {
  return path.join(STORED_DIR, `${safeSlug(slug)}.vtt`);
}

export function getStoredMovie(slug: string): StoredMovie | null {
  const clean = safeSlug(slug);
  if (!clean) return null;
  try {
    const metaFile = storedMetaPath(clean);
    if (!fs.existsSync(metaFile) || !fs.existsSync(storedVideoPath(clean))) return null;
    const parsed = JSON.parse(fs.readFileSync(metaFile, "utf8")) as StoredMovie;
    const stat = fs.statSync(storedVideoPath(clean));
    return { ...parsed, size: stat.size };
  } catch {
    return null;
  }
}

export function listStoredMovies(): StoredMovie[] {
  try {
    if (!fs.existsSync(STORED_DIR)) return [];
    const items: StoredMovie[] = [];
    for (const file of fs.readdirSync(STORED_DIR)) {
      if (!file.endsWith(".json")) continue;
      const slug = file.slice(0, -5);
      const item = getStoredMovie(slug);
      if (item) items.push(item);
    }
    return items.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function deleteStoredMovie(slug: string): boolean {
  const clean = safeSlug(slug);
  if (!clean) return false;
  jobs.delete(clean);
  let removed = false;
  for (const file of [storedVideoPath(clean), storedMetaPath(clean), storedSubtitlePath(clean)]) {
    try {
      if (fs.existsSync(file)) {
        fs.rmSync(file, { force: true });
        removed = true;
      }
    } catch {}
  }
  return removed;
}

export function getStorageJob(slug: string): StorageJob | null {
  return jobs.get(safeSlug(slug)) || null;
}

function diskFreeBytes(dir: string): number {
  try {
    const stat = fs.statfsSync(dir);
    return Number(stat.bavail) * Number(stat.bsize);
  } catch {
    return Number.MAX_SAFE_INTEGER;
  }
}

type VideoSource = { kind: "hls"; url: string; provider: string };

async function findBeamcubeSource(title: Title): Promise<VideoSource | null> {
  try {
    const source = await beamcubePlaySource(title);
    if (!source) return null;
    if (source.type === "hls" || /\.m3u8(?:$|\?)/i.test(source.url)) {
      return { kind: "hls", url: source.url, provider: "Beamcube" };
    }
    return null;
  } catch {
    return null;
  }
}

async function findVideoSource(title: Title): Promise<VideoSource | null> {
  return findBeamcubeSource(title);
}

function fetchHlsHeaders(): Record<string, string> {
  return {
    "User-Agent": BEAMCUBE_UA,
    Accept: "*/*",
    Referer: "https://embed.beamcube.top/",
    Origin: "https://embed.beamcube.top",
  };
}

function parseHlsPlaylist(text: string, baseUrl: string): {
  variant: string | null;
  init: string | null;
  segments: Array<{ url: string; duration: number }>;
  targetDuration: number;
} {
  const lines = text
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  let variant: string | null = null;
  let bestBandwidth = -1;
  let init: string | null = null;
  const segments: Array<{ url: string; duration: number }> = [];
  let pendingDuration = 0;
  let targetDuration = 6;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.startsWith("#EXT-X-STREAM-INF")) {
      const bandwidth = Number((line.match(/BANDWIDTH=(\d+)/) || [])[1] || 0);
      const next = lines[i + 1];
      if (next && !next.startsWith("#") && bandwidth >= bestBandwidth) {
        bestBandwidth = bandwidth;
        variant = new URL(next, baseUrl).toString();
      }
      continue;
    }
    if (line.startsWith("#EXT-X-MAP")) {
      const uri = (line.match(/URI="([^"]+)"/) || [])[1];
      if (uri) init = new URL(uri, baseUrl).toString();
      continue;
    }
    if (line.startsWith("#EXT-X-TARGETDURATION")) {
      targetDuration = Math.max(targetDuration, Number(line.split(":")[1]) || 6);
      continue;
    }
    if (line.startsWith("#EXTINF")) {
      pendingDuration = Number((line.match(/#EXTINF:([\d.]+)/) || [])[1] || 5);
      continue;
    }
    if (line.startsWith("#")) continue;
    if ((pendingDuration > 0 || segments.length === 0) && segments.length < MAX_HLS_SEGMENTS) {
      segments.push({ url: new URL(line, baseUrl).toString(), duration: pendingDuration || 5 });
      pendingDuration = 0;
    }
  }
  return { variant, init, segments, targetDuration };
}

async function downloadHlsToLocal(
  slug: string,
  masterUrl: string,
  update: (patch: Partial<StorageJob>) => void,
): Promise<string> {
  const dir = path.join(TMP_DIR, `${slug}-hls`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const headers = fetchHlsHeaders();
  const masterRes = await mediaFetch(masterUrl, headers, 30000);
  if (!masterRes.ok) throw new Error(`hls_master_${masterRes.status}`);
  const masterText = await masterRes.text();
  const master = parseHlsPlaylist(masterText, masterUrl);
  let mediaUrl = masterUrl;
  let media = master;
  if (master.variant) {
    mediaUrl = master.variant;
    const mediaRes = await mediaFetch(mediaUrl, headers, 30000);
    if (!mediaRes.ok) throw new Error(`hls_media_${mediaRes.status}`);
    media = parseHlsPlaylist(await mediaRes.text(), mediaUrl);
  }
  if (!media.segments.length) throw new Error("hls_empty");
  const total = media.segments.length;
  let initName = "";
  if (media.init) {
    const res = await mediaFetch(media.init, headers, 60000);
    if (!res.ok) throw new Error(`hls_init_${res.status}`);
    const initLength = Number(res.headers.get("content-length") || 0);
    if (Number.isFinite(initLength) && initLength > MAX_HLS_SEGMENT_BYTES) throw new Error("hls_init_too_large");
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length > MAX_HLS_SEGMENT_BYTES) throw new Error("hls_init_too_large");
    initName = "init.mp4";
    fs.writeFileSync(path.join(dir, initName), buffer, { mode: 0o600 });
  }
  let downloaded = 0;
  let bytes = 0;
  let cursor = 0;
  const worker = async () => {
    while (cursor < total) {
      const index = cursor;
      cursor += 1;
      if (diskFreeBytes(STORED_DIR) < MIN_FREE_BYTES) throw new Error("disk_full");
      const segment = media.segments[index];
      const res = await mediaFetch(segment.url, headers, 120000);
      if (!res.ok) throw new Error(`hls_segment_${res.status}`);
      const segmentLength = Number(res.headers.get("content-length") || 0);
      if (Number.isFinite(segmentLength) && segmentLength > MAX_HLS_SEGMENT_BYTES) throw new Error("hls_segment_too_large");
      const buffer = Buffer.from(await res.arrayBuffer());
      if (buffer.length > MAX_HLS_SEGMENT_BYTES) throw new Error("hls_segment_too_large");
      bytes += buffer.length;
      if (bytes > MAX_HLS_TOTAL_BYTES) throw new Error("hls_total_too_large");
      fs.writeFileSync(path.join(dir, `seg-${String(index + 1).padStart(5, "0")}.mp4`), buffer, {
        mode: 0o600,
      });
      downloaded += 1;
      update({
        status: "downloading",
        bytes,
        progress: Math.min(80, Math.round((downloaded / total) * 80)),
        message: `Descargando película… ${Math.round((downloaded / total) * 100)}%`,
      });
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  const playlistLines = [
    "#EXTM3U",
    "#EXT-X-VERSION:7",
    `#EXT-X-TARGETDURATION:${Math.ceil(media.targetDuration)}`,
    "#EXT-X-MEDIA-SEQUENCE:0",
    "#EXT-X-PLAYLIST-TYPE:VOD",
    "#EXT-X-INDEPENDENT-SEGMENTS",
  ];
  if (initName) playlistLines.push(`#EXT-X-MAP:URI="${initName}"`);
  media.segments.forEach((segment, index) => {
    playlistLines.push(`#EXTINF:${segment.duration.toFixed(3)},`);
    playlistLines.push(`seg-${String(index + 1).padStart(5, "0")}.mp4`);
  });
  playlistLines.push("#EXT-X-ENDLIST");
  const localPlaylist = path.join(dir, "index.m3u8");
  fs.writeFileSync(localPlaylist, playlistLines.join("\n") + "\n", { mode: 0o600 });
  return localPlaylist;
}

function runFfmpeg(input: string, output: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const args = [
      "-y",
      "-i",
      input,
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      "30",
      "-vf",
      "scale=-2:720",
      "-c:a",
      "aac",
      "-b:a",
      "96k",
      "-movflags",
      "+faststart",
      output,
    ];
    const child = spawn("nice", ["-n", "10", "ffmpeg", ...args], {
      stdio: ["ignore", "ignore", "pipe"],
    });
    let errTail = "";
    child.stderr.on("data", (chunk: Buffer) => {
      errTail = (errTail + chunk.toString()).slice(-4000);
    });
    child.on("error", (error) => reject(error));
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg_${code}: ${errTail.slice(-400)}`));
    });
  });
}

async function runStorageJob(
  job: StorageJob,
  title: Title,
  source: VideoSource,
): Promise<void> {
  ensureDirs();
  const slug = job.slug;
  const outFile = path.join(TMP_DIR, `${slug}.mp4`);
  const update = (patch: Partial<StorageJob>) => {
    Object.assign(job, patch, { updatedAt: Date.now() });
  };
  try {
    if (diskFreeBytes(STORED_DIR) < MIN_FREE_BYTES) {
      update({ status: "paused", error: "disk_full", message: "Disco casi lleno: guardado en pausa." });
      return;
    }
    update({ status: "downloading", message: "Descargando película…" });
    let inputFile = "";
    let bytes = 0;
    try {
      inputFile = await downloadHlsToLocal(slug, source.url, update);
      bytes = job.bytes;
    } catch (error) {
      if (String((error as Error).message) === "disk_full") {
        update({ status: "paused", error: "disk_full", message: "Disco casi lleno: guardado en pausa." });
        return;
      }
      throw error;
    }
    update({
      status: "processing",
      bytes,
      progress: 82,
      message: "Comprimiendo y preparando MP4…",
    });
    await runFfmpeg(inputFile, outFile);
    const target = storedVideoPath(slug);
    try {
      fs.renameSync(outFile, target);
    } catch {
      fs.copyFileSync(outFile, target);
      fs.rmSync(outFile, { force: true });
    }
    const subtitles: string | null = null;
    const stat = fs.statSync(target);
    const stored: StoredMovie = {
      slug,
      tmdbId: title.tmdbId,
      type: title.type,
      title: title.title,
      year: title.year,
      overview: title.overview,
      genres: title.genres,
      cast: title.cast.map((member) => ({
        id: member.id,
        name: member.name,
        character: member.character,
      })),
      posterPath: title.posterPath || null,
      backdropPath: title.backdropPath || null,
      file: path.basename(target),
      size: stat.size,
      subtitles,
      source: source.provider,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    fs.writeFileSync(storedMetaPath(slug), JSON.stringify(stored, null, 2), { mode: 0o600 });
    update({
      status: "done",
      bytes: stat.size,
      total: stat.size,
      progress: 100,
      message: "Película guardada en el servidor.",
      error: "",
      finishedAt: Date.now(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "storage_failed";
    update({
      status: message === "disk_full" ? "paused" : "error",
      error: message === "disk_full" ? "disk_full" : message,
      message:
        message === "disk_full"
          ? "Disco casi lleno: guardado en pausa."
          : "No se pudo guardar la película.",
    });
  } finally {
    // No dejar nunca restos de descargas ni temporales en disco.
    try {
      fs.rmSync(outFile, { force: true });
    } catch {}
    try {
      fs.rmSync(path.join(TMP_DIR, `${slug}-hls`), { recursive: true, force: true });
    } catch {}
  }
}

export async function startStorageJob(
  title: Title,
  sourceOverride?: VideoSource,
): Promise<StorageJob> {
  cleanupStaleTmp();
  const slug = safeSlug(title.slug);
  if (getStoredMovie(slug)) {
    const stored = getStoredMovie(slug) as StoredMovie;
    const done: StorageJob = {
      id: slug,
      slug,
      title: title.title,
      status: "done",
      bytes: stored.size,
      total: stored.size,
      progress: 100,
      message: "Película ya guardada en el servidor.",
      error: "",
      createdAt: stored.createdAt,
      updatedAt: Date.now(),
      finishedAt: Date.now(),
    };
    trimJobs();
    jobs.set(slug, done);
    return done;
  }
  const active = jobs.get(slug);
  if (active && ["queued", "downloading", "processing"].includes(active.status)) {
    return active;
  }
  const job: StorageJob = {
    id: slug,
    slug,
    title: title.title,
    status: "queued",
    bytes: 0,
    total: 0,
    progress: 0,
    message: "En cola…",
    error: "",
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  trimJobs();
  jobs.set(slug, job);
  const source = sourceOverride || (await findVideoSource(title));
  if (!source) {
    job.status = "error";
    job.error = "no_direct_source";
    job.message = "No hay una fuente descargable para esta película.";
    job.updatedAt = Date.now();
    return job;
  }
  void runStorageJob(job, title, source);
  return job;
}

export function listStorageJobs(): StorageJob[] {
  return [...jobs.values()];
}
