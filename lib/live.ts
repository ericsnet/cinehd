import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { lookup } from "node:dns/promises";
import readline from "node:readline";
import zlib from "node:zlib";
import { Readable } from "node:stream";
import { DATA_DIR } from "./store";

const PLAYLIST_URL = "https://iptv-org.github.io/iptv/countries/es.m3u";
const CHANNELS_FILE = path.join(DATA_DIR, "live-channels.json");
const EPG_FILE = path.join(DATA_DIR, "live-epg.json");
const SECRET_FILE = path.join(DATA_DIR, "live-proxy.key");
const CHANNELS_TTL = 30 * 60 * 1000;
const EPG_TTL = 6 * 60 * 60 * 1000;
const LIVE_UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

export interface LiveChannelInternal {
  id: string;
  name: string;
  logoUrl: string;
  tvgId: string;
  category: string;
  categories: string[];
  url: string;
  hls: boolean;
  geoBlocked: boolean;
  not24h: boolean;
  quality?: string;
}

export interface LiveProgram {
  start: number;
  stop: number;
  title: string;
}

export interface LiveGuideSlot {
  now: LiveProgram | null;
  next: LiveProgram | null;
}

interface ChannelsEntry {
  version?: number;
  at: number;
  channels: LiveChannelInternal[];
  epgUrl: string;
}

const CHANNELS_VERSION = 3;

interface EpgEntry {
  at: number;
  byTvg: Record<string, LiveProgram[]>;
}

const CATEGORY_LABELS: Record<string, string> = {
  general: "General",
  news: "Noticias",
  sports: "Deportes",
  entertainment: "Entretenimiento",
  movies: "Cine",
  series: "Series",
  music: "Música",
  kids: "Infantil",
  documentary: "Documentales",
  culture: "Cultura",
  religious: "Religioso",
  legislative: "Parlamento",
  weather: "El tiempo",
  public: "Público",
  shop: "Compras",
  lifestyle: "Estilo de vida",
  science: "Ciencia",
  education: "Educación",
  travel: "Viajes",
  outdoor: "Aire libre",
  auto: "Motor",
  business: "Negocios",
  comedy: "Comedia",
  cooking: "Cocina",
  family: "Familia",
  classic: "Clásicos",
  animation: "Animación",
  talk: "Debate",
  reality: "Reality",
  game: "Juegos",
  relaxation: "Relax",
};

function labelForCategory(token: string): string {
  const key = token.trim().toLowerCase();
  if (!key || key === "undefined" || key === "unknown") return "";
  return CATEGORY_LABELS[key] || token.trim();
}

// El nombre del canal va tras la primera coma que queda fuera de comillas.
// Los user-agent del playlist pueden incluir comas ("... KHTML, like Gecko").
function splitExtinfBody(body: string): { attrPart: string; rawName: string } {
  let inQuotes = false;
  for (let index = 0; index < body.length; index += 1) {
    const char = body[index];
    if (char === '"') inQuotes = !inQuotes;
    else if (char === "," && !inQuotes) {
      return { attrPart: body.slice(0, index), rawName: body.slice(index + 1).trim() };
    }
  }
  return { attrPart: body, rawName: "" };
}

function ensureDataDir(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  } catch {}
}

function parseAttrs(value: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z0-9_-]+)="([^"]*)"/g;
  let match: RegExpExecArray | null = null;
  while ((match = re.exec(value))) {
    attrs[match[1].toLowerCase()] = match[2];
  }
  return attrs;
}

function parsePlaylist(text: string): { channels: LiveChannelInternal[]; epgUrl: string } {
  const channels: LiveChannelInternal[] = [];
  const seen = new Set<string>();
  let epgUrl = "";
  let pending:
    | { tvgId: string; logo: string; group: string; rawName: string }
    | null = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("#EXTM3U")) {
      const match = line.match(/x-tvg-url="([^"]+)"/i);
      if (match) epgUrl = match[1].trim();
      continue;
    }
    if (line.startsWith("#EXTINF:")) {
      const body = line.slice("#EXTINF:".length);
      const { attrPart, rawName: parsedName } = splitExtinfBody(body);
      const attrs = parseAttrs(attrPart);
      const rawName = parsedName;
      pending = {
        tvgId: (attrs["tvg-id"] || "").trim(),
        logo: (attrs["tvg-logo"] || "").trim(),
        group: (attrs["group-title"] || "").trim(),
        rawName: rawName || attrs["tvg-name"] || attrs["tvg-id"] || "Canal",
      };
      continue;
    }
    if (line.startsWith("#") || !pending) continue;
    const url = line;
    if (!/^https?:\/\//i.test(url)) {
      pending = null;
      continue;
    }
    if (/\.mpd(?:$|\?)/i.test(url)) {
      // DASH no se reproduce en el reproductor HLS/nativo.
      pending = null;
      continue;
    }
    const rawName = pending.rawName;
    const groupTokens = pending.group
      .split(";")
      .map((token) => token.trim())
      .filter(Boolean);
    if (groupTokens.some((token) => /^(xxx|adult|porn)/i.test(token))) {
      pending = null;
      continue;
    }
    const flags = (rawName.match(/\[[^\]]+\]/g) || []).join(" ").toLowerCase();
    if (/offline/.test(flags)) {
      pending = null;
      continue;
    }
    const geoBlocked = /geo[- ]?blocked/.test(flags);
    const not24h = /not 24\/7/.test(flags);
    const quality = rawName.match(/\((\d{3,4}[pi])\)/i)?.[1];
    const name =
      rawName
        .replace(/\s*\[[^\]]*\]\s*/g, " ")
        .replace(/\s*\(\d{3,4}[pi]\)\s*/i, " ")
        .replace(/\s+/g, " ")
        .trim() || rawName.trim();
    const categories = Array.from(
      new Set(groupTokens.map(labelForCategory).filter(Boolean)),
    );
    const category = categories[0] || "Otros";
    const id = crypto.createHash("sha1").update(`${url}|${name}`).digest("hex").slice(0, 12);
    const isDirectFile = /\.(?:mp4|webm|mov|mkv)(?:$|\?)/i.test(url);
    if (!seen.has(id)) {
      seen.add(id);
      channels.push({
        id,
        name,
        logoUrl: pending.logo,
        tvgId: pending.tvgId,
        category,
        categories,
        url,
        hls: !isDirectFile,
        geoBlocked,
        not24h,
        quality,
      });
    }
    pending = null;
  }
  return { channels, epgUrl };
}

let channelsCache: ChannelsEntry | null = null;
let channelsLoadedFromDisk = false;
let channelsPromise: Promise<ChannelsEntry> | null = null;

function readChannelsDisk(): ChannelsEntry | null {
  try {
    if (!fs.existsSync(CHANNELS_FILE)) return null;
    const parsed = JSON.parse(fs.readFileSync(CHANNELS_FILE, "utf8")) as ChannelsEntry;
    if (!parsed || !Array.isArray(parsed.channels)) return null;
    return {
      version: Number(parsed.version) || 0,
      at: Number(parsed.at) || 0,
      epgUrl: typeof parsed.epgUrl === "string" ? parsed.epgUrl : "",
      channels: parsed.channels.filter((item) => item && item.id && item.url && item.name),
    };
  } catch {
    return null;
  }
}

function writeChannelsDisk(entry: ChannelsEntry): void {
  try {
    ensureDataDir();
    const tmp = `${CHANNELS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(entry), { mode: 0o600 });
    fs.renameSync(tmp, CHANNELS_FILE);
  } catch {}
}

async function loadChannels(): Promise<ChannelsEntry> {
  try {
    const response = await fetch(PLAYLIST_URL, {
      headers: { "User-Agent": LIVE_UA, Accept: "text/plain,*/*" },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`playlist ${response.status}`);
    const parsed = parsePlaylist(await response.text());
    if (!parsed.channels.length) throw new Error("playlist vacía");
    const entry: ChannelsEntry = {
      version: CHANNELS_VERSION,
      at: Date.now(),
      channels: parsed.channels,
      epgUrl: parsed.epgUrl,
    };
    channelsCache = entry;
    writeChannelsDisk(entry);
    return entry;
  } catch (error) {
    console.error("[proxyhd] no se pudo cargar la lista de TV en directo:", error);
    if (channelsCache) return channelsCache;
    const disk = readChannelsDisk();
    if (disk) {
      channelsCache = disk;
      return disk;
    }
    return { at: 0, channels: [], epgUrl: "" };
  }
}

export async function getLiveChannels(): Promise<{
  channels: LiveChannelInternal[];
  epgUrl: string;
  updatedAt: number;
}> {
  if (!channelsLoadedFromDisk) {
    channelsLoadedFromDisk = true;
    channelsCache = channelsCache || readChannelsDisk();
  }
  if (
    channelsCache &&
    channelsCache.version === CHANNELS_VERSION &&
    Date.now() - channelsCache.at < CHANNELS_TTL
  ) {
    return { channels: channelsCache.channels, epgUrl: channelsCache.epgUrl, updatedAt: channelsCache.at };
  }
  if (!channelsPromise) {
    channelsPromise = loadChannels().finally(() => {
      channelsPromise = null;
    });
  }
  const entry = await channelsPromise;
  return { channels: entry.channels, epgUrl: entry.epgUrl, updatedAt: entry.at };
}

export function findLiveChannelById(
  channels: LiveChannelInternal[],
  id: string,
): LiveChannelInternal | undefined {
  return channels.find((channel) => channel.id === id);
}

let epgCache: EpgEntry | null = null;
let epgLoadedFromDisk = false;
let epgPromise: Promise<void> | null = null;
let lastEpgAttempt = 0;

function readEpgDisk(): EpgEntry | null {
  try {
    if (!fs.existsSync(EPG_FILE)) return null;
    const parsed = JSON.parse(fs.readFileSync(EPG_FILE, "utf8")) as EpgEntry;
    if (!parsed || typeof parsed.byTvg !== "object") return null;
    return { at: Number(parsed.at) || 0, byTvg: parsed.byTvg };
  } catch {
    return null;
  }
}

function writeEpgDisk(entry: EpgEntry): void {
  try {
    ensureDataDir();
    const tmp = `${EPG_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(entry), { mode: 0o600 });
    fs.renameSync(tmp, EPG_FILE);
  } catch {}
}

function decodeXml(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

function parseXmltvTime(value: string): number {
  const match = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\s*([+-]\d{4})?/.exec(
    String(value || "").trim(),
  );
  if (!match) return 0;
  const [, year, month, day, hour, minute, second, offset] = match;
  let ms = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second || "0"),
  );
  if (offset) {
    const sign = offset[0] === "-" ? -1 : 1;
    const offsetMinutes = Number(offset.slice(1, 3)) * 60 + Number(offset.slice(3, 5));
    ms -= sign * offsetMinutes * 60_000;
  }
  return ms;
}

function parseProgramme(
  chunk: string,
  allowedIds: Set<string>,
  byTvg: Record<string, LiveProgram[]>,
  minStart: number,
  maxStart: number,
): void {
  const tagMatch = chunk.match(/<programme\b([^>]*)>/i);
  if (!tagMatch) return;
  const attrs = parseAttrs(tagMatch[1]);
  const channel = decodeXml((attrs.channel || "").trim());
  if (!channel || !allowedIds.has(channel)) return;
  const start = parseXmltvTime(attrs.start || "");
  const stop = parseXmltvTime(attrs.stop || "");
  if (!start || !stop || stop <= minStart || start >= maxStart) return;
  const titleMatch = chunk.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch
    ? decodeXml(titleMatch[1].replace(/<[^>]+>/g, "").trim()).slice(0, 200)
    : "";
  if (!title) return;
  if (!byTvg[channel]) byTvg[channel] = [];
  byTvg[channel].push({ start, stop, title });
}

async function refreshEpg(channels: LiveChannelInternal[], epgUrl: string): Promise<void> {
  const allowedIds = new Set<string>();
  for (const channel of channels) {
    if (!channel.tvgId) continue;
    allowedIds.add(channel.tvgId);
    allowedIds.add(channel.tvgId.replace(/@.*$/, ""));
  }
  if (!allowedIds.size) return;
  const response = await fetch(epgUrl, {
    headers: {
      "User-Agent": LIVE_UA,
      Accept: "application/gzip, application/xml, text/xml, */*",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok || !response.body) throw new Error(`epg ${response.status}`);
  const gzipped =
    /\.gz(?:$|\?)/i.test(epgUrl) || /gzip/i.test(response.headers.get("content-type") || "");
  const source = Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]);
  const stream = gzipped ? source.pipe(zlib.createGunzip()) : source;
  const reader = readline.createInterface({ input: stream, crlfDelay: Infinity });
  const now = Date.now();
  const minStart = now - 8 * 60 * 60 * 1000;
  const maxStart = now + 72 * 60 * 60 * 1000;
  const byTvg: Record<string, LiveProgram[]> = {};
  let block = "";
  let inProgramme = false;
  for await (const line of reader) {
    if (!inProgramme) {
      const index = line.indexOf("<programme");
      if (index < 0) continue;
      inProgramme = true;
      block = line.slice(index);
    } else {
      block += `\n${line}`;
    }
    const endIndex = block.indexOf("</programme>");
    if (endIndex >= 0) {
      parseProgramme(block.slice(0, endIndex + 12), allowedIds, byTvg, minStart, maxStart);
      block = "";
      inProgramme = false;
    } else if (block.length > 200_000) {
      block = "";
      inProgramme = false;
    }
  }
  for (const list of Object.values(byTvg)) list.sort((a, b) => a.start - b.start);
  const entry: EpgEntry = { at: Date.now(), byTvg };
  epgCache = entry;
  epgLoadedFromDisk = true;
  writeEpgDisk(entry);
}

function programsFor(byTvg: Record<string, LiveProgram[]>, tvgId: string): LiveProgram[] {
  if (!tvgId) return [];
  return byTvg[tvgId] || byTvg[tvgId.replace(/@.*$/, "")] || [];
}

export async function getLiveGuide(): Promise<{
  updatedAt: number;
  items: Record<string, LiveGuideSlot>;
}> {
  const { channels, epgUrl } = await getLiveChannels();
  if (!epgLoadedFromDisk) {
    epgLoadedFromDisk = true;
    epgCache = readEpgDisk();
  }
  const nowForEpg = Date.now();
  if (
    epgUrl &&
    (!epgCache || nowForEpg - epgCache.at > EPG_TTL) &&
    !epgPromise &&
    nowForEpg - lastEpgAttempt > 10 * 60 * 1000
  ) {
    lastEpgAttempt = nowForEpg;
    epgPromise = refreshEpg(channels, epgUrl)
      .catch((error) => {
        console.error("[proxyhd] no se pudo actualizar la guía de TV:", error);
      })
      .finally(() => {
        epgPromise = null;
      });
  }
  const nowMs = Date.now();
  const items: Record<string, LiveGuideSlot> = {};
  const byTvg = epgCache?.byTvg || {};
  for (const channel of channels) {
    const programs = programsFor(byTvg, channel.tvgId);
    if (!programs.length) continue;
    let now: LiveProgram | null = null;
    let next: LiveProgram | null = null;
    for (const program of programs) {
      if (program.start <= nowMs && program.stop > nowMs) {
        now = program;
      } else if (program.start > nowMs && (!next || program.start < next.start)) {
        next = program;
      }
    }
    if (now || next) items[channel.id] = { now, next };
  }
  return { updatedAt: epgCache?.at || 0, items };
}

// ------------------------------ signed proxy --------------------------------

let secretCache: Buffer | null = null;

function liveSecret(): Buffer {
  if (secretCache) return secretCache;
  ensureDataDir();
  try {
    if (fs.existsSync(SECRET_FILE)) {
      const hex = fs.readFileSync(SECRET_FILE, "utf8").trim();
      if (/^[0-9a-f]{32,}$/i.test(hex)) {
        secretCache = Buffer.from(hex, "hex");
        return secretCache;
      }
    }
  } catch {}
  const bytes = crypto.randomBytes(32);
  try {
    fs.writeFileSync(SECRET_FILE, bytes.toString("hex"), { mode: 0o600 });
  } catch {}
  secretCache = bytes;
  return secretCache;
}

export function signLiveUrl(rawUrl: string): string {
  const encoded = Buffer.from(rawUrl, "utf8").toString("base64url");
  const signature = crypto.createHmac("sha256", liveSecret()).update(rawUrl).digest("base64url");
  return `${encoded}.${signature}`;
}

export function verifyLiveToken(token: string): string | null {
  const [encoded, signature] = String(token || "").split(".");
  if (!encoded || !signature) return null;
  let rawUrl = "";
  try {
    rawUrl = Buffer.from(encoded, "base64url").toString("utf8");
  } catch {
    return null;
  }
  const expected = crypto.createHmac("sha256", liveSecret()).update(rawUrl).digest("base64url");
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return rawUrl;
}

function isPrivateIp(address: string): boolean {
  const ip = address.toLowerCase().replace(/^\[|\]$/g, "");
  if (ip.includes(":")) {
    return (
      ip === "::1" ||
      ip === "::" ||
      ip.startsWith("fc") ||
      ip.startsWith("fd") ||
      ip.startsWith("fe80") ||
      ip.startsWith("::ffff:127.") ||
      ip.startsWith("::ffff:10.") ||
      ip.startsWith("::ffff:192.168.") ||
      /^::ffff:172\.(1[6-9]|2\d|3[01])\./.test(ip)
    );
  }
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return true;
  }
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
}

export async function assertSafeRemoteUrl(rawUrl: string): Promise<URL> {
  const url = new URL(rawUrl);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("protocol");
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new Error("private-host");
  }
  const literal = /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(":");
  if (literal) {
    if (isPrivateIp(host)) throw new Error("private-ip");
    return url;
  }
  const records = await lookup(host, { all: true, verbatim: true }).catch(() => []);
  if (!records.length) throw new Error("dns");
  if (records.some((record) => isPrivateIp(record.address))) throw new Error("private-ip");
  return url;
}

export async function safeRemoteFetch(
  rawUrl: string,
  init: RequestInit,
  maxRedirects = 5,
): Promise<{ response: Response; finalUrl: string }> {
  let current = rawUrl;
  for (let index = 0; index <= maxRedirects; index += 1) {
    const safe = await assertSafeRemoteUrl(current);
    const response = await fetch(safe.toString(), { ...init, redirect: "manual" });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      try {
        await response.body?.cancel();
      } catch {}
      if (!location || index === maxRedirects) return { response, finalUrl: safe.toString() };
      current = new URL(location, safe).toString();
      continue;
    }
    return { response, finalUrl: safe.toString() };
  }
  throw new Error("too-many-redirects");
}

export function rewriteLivePlaylist(
  text: string,
  baseUrl: string,
  basePath: string,
  proxyPath = "/api/live/proxy",
): string {
  const proxyPrefix = `${basePath}${proxyPath}?u=`;
  const toProxy = (value: string): string => {
    try {
      const absolute = new URL(value, baseUrl).toString();
      if (!/^https?:/i.test(absolute)) return value;
      return `${proxyPrefix}${encodeURIComponent(signLiveUrl(absolute))}`;
    } catch {
      return value;
    }
  };
  return text
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith("#")) {
        return line.replace(/URI="([^"]+)"/g, (_match, uri: string) => `URI="${toProxy(uri)}"`);
      }
      return toProxy(trimmed);
    })
    .join("\n");
}

export async function proxyLiveResponse(options: {
  targetUrl: string;
  range?: string | null;
  accept?: string | null;
  basePath: string;
  proxyPath?: string;
  referer?: string;
  extraHeaders?: Record<string, string>;
}): Promise<Response> {
  const {
    targetUrl,
    range,
    accept,
    basePath,
    proxyPath = "/api/live/proxy",
    referer,
    extraHeaders,
  } = options;
  const headers: Record<string, string> = {
    "User-Agent": LIVE_UA,
    Accept: accept || "*/*",
  };
  try {
    headers.Referer = referer || `${new URL(targetUrl).origin}/`;
  } catch {}
  if (extraHeaders) Object.assign(headers, extraHeaders);
  if (range) headers.Range = range;
  let result: { response: Response; finalUrl: string };
  try {
    result = await safeRemoteFetch(targetUrl, {
      headers,
      signal: AbortSignal.timeout(30000),
    });
  } catch (error) {
    console.error("[proxyhd] fallo al pedir stream de TV:", error);
    return new Response("No disponible", { status: 502 });
  }
  const { response, finalUrl } = result;
  if (response.status >= 400) {
    return new Response("No disponible", { status: response.status === 404 ? 404 : 502 });
  }
  const contentType = response.headers.get("content-type") || "";
  const isPlaylist =
    /mpegurl/i.test(contentType) ||
    /\.m3u8(?:$|[?#])/i.test(finalUrl) ||
    /[?&](?:type|format|output)=m3u8/i.test(finalUrl);
  if (isPlaylist) {
    const text = await response.text();
    const rewritten = rewriteLivePlaylist(text, finalUrl, basePath, proxyPath);
    return new Response(rewritten, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.apple.mpegurl; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }
  const outHeaders = new Headers();
  for (const key of [
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
    "last-modified",
  ]) {
    const value = response.headers.get(key);
    if (value) outHeaders.set(key, value);
  }
  if (!outHeaders.has("content-type")) outHeaders.set("content-type", "application/octet-stream");
  outHeaders.set(
    "Cache-Control",
    /^image\//i.test(contentType) ? "private, max-age=86400" : "no-store",
  );
  return new Response(response.body, { status: response.status, headers: outHeaders });
}
