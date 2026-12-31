import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DATA_DIR } from "./store";

export interface UserState {
  watchlist: string[];
  progress: Record<string, unknown>;
  source: Record<string, string>;
  history: string[];
  liveFavorites: string[];
  liveLast: string;
  updatedAt: number;
}

const USERS_DIR = path.join(DATA_DIR, "users");

const MAX_STATE_BYTES = 256 * 1024;
const MAX_STRING = 200;
const MAX_SOURCE_ENTRIES = 200;
const MAX_SOURCE_VALUE = 200;
const MAX_PROGRESS_ENTRIES = 500;

function safeUser(username: string): string {
  const raw = String(username || "local").trim();
  if (/^[a-z0-9][a-z0-9_.-]{0,63}$/.test(raw) && raw !== "." && raw !== "..") return raw;
  const hash = crypto.createHash("sha256").update(raw).digest("hex").slice(0, 40);
  return `u-${hash}`;
}

function cleanString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return value.slice(0, MAX_STRING);
}

export function userStateFile(username: string): string {
  fs.mkdirSync(USERS_DIR, { recursive: true, mode: 0o700 });
  return path.join(USERS_DIR, `${safeUser(username)}.json`);
}

export function readUserState(username: string): UserState {
  try {
    const file = userStateFile(username);
    if (!fs.existsSync(file)) {
      return {
        watchlist: [],
        progress: {},
        source: {},
        history: [],
        liveFavorites: [],
        liveLast: "",
        updatedAt: 0,
      };
    }
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<UserState>;
    return {
      watchlist: Array.isArray(parsed.watchlist)
        ? parsed.watchlist.filter((item): item is string => typeof item === "string").slice(0, 500)
        : [],
      progress:
        parsed.progress && typeof parsed.progress === "object" && !Array.isArray(parsed.progress)
          ? (parsed.progress as Record<string, unknown>)
          : {},
      source:
        parsed.source && typeof parsed.source === "object" && !Array.isArray(parsed.source)
          ? (parsed.source as Record<string, string>)
          : {},
      history: Array.isArray(parsed.history)
        ? parsed.history.filter((item): item is string => typeof item === "string").slice(0, 50)
        : [],
      liveFavorites: Array.isArray(parsed.liveFavorites)
        ? parsed.liveFavorites
            .filter((item): item is string => typeof item === "string")
            .slice(0, 300)
        : [],
      liveLast: typeof parsed.liveLast === "string" ? parsed.liveLast.slice(0, 64) : "",
      updatedAt: Number(parsed.updatedAt) || 0,
    };
  } catch {
    return {
      watchlist: [],
      progress: {},
      source: {},
      history: [],
      liveFavorites: [],
      liveLast: "",
      updatedAt: 0,
    };
  }
}

export function writeUserState(username: string, state: UserState): UserState {
  const file = userStateFile(username);
  const tmp = `${file}.tmp`;
  const serialized = JSON.stringify(state, null, 2);
  if (Buffer.byteLength(serialized, "utf8") > MAX_STATE_BYTES) {
    return readUserState(username);
  }
  fs.writeFileSync(tmp, serialized, { mode: 0o600 });
  fs.renameSync(tmp, file);
  return state;
}

function sanitizeProgress(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value).slice(0, MAX_PROGRESS_ENTRIES)) {
    if (!key || typeof entry !== "object" || !entry || Array.isArray(entry)) continue;
    const clean: Record<string, unknown> = {};
    for (const [field, raw] of Object.entries(entry as Record<string, unknown>).slice(0, 20)) {
      if (typeof raw === "string") clean[field.slice(0, 40)] = raw.slice(0, MAX_STRING);
      else if (typeof raw === "number" && Number.isFinite(raw)) clean[field.slice(0, 40)] = raw;
      else if (typeof raw === "boolean") clean[field.slice(0, 40)] = raw;
    }
    out[String(key).slice(0, 160)] = clean;
  }
  return out;
}

export function mergeUserState(username: string, patch: Record<string, unknown>): UserState {
  const current = readUserState(username);
  const next: UserState = {
    watchlist: Array.isArray(patch.watchlist)
      ? patch.watchlist.map(cleanString).filter((item): item is string => Boolean(item)).slice(0, 500)
      : current.watchlist,
    progress: current.progress,
    source: current.source,
    history: current.history,
    liveFavorites: current.liveFavorites,
    liveLast: current.liveLast,
    updatedAt: Date.now(),
  };
  if (Array.isArray(patch.liveFavorites)) {
    next.liveFavorites = patch.liveFavorites
      .map(cleanString)
      .filter((item): item is string => Boolean(item))
      .slice(0, 300);
  }
  if (typeof patch.liveLast === "string") {
    next.liveLast = cleanString(patch.liveLast) || "";
  }
  if (patch.progress !== undefined) {
    // El cliente envía el mapa completo; así una película terminada desaparece
    // también de «Continuar» en el resto de dispositivos.
    next.progress = sanitizeProgress(patch.progress);
  }
  if (patch.source && typeof patch.source === "object" && !Array.isArray(patch.source)) {
    const merged: Record<string, string> = { ...current.source };
    for (const [key, raw] of Object.entries(patch.source as Record<string, unknown>)) {
      if (Object.keys(merged).length >= MAX_SOURCE_ENTRIES) break;
      const k = key.slice(0, MAX_STRING);
      const v = cleanString(raw);
      if (k && v !== null) merged[k] = v.slice(0, MAX_SOURCE_VALUE);
    }
    next.source = merged;
  }
  if (Array.isArray(patch.history)) {
    next.history = patch.history
      .map(cleanString)
      .filter((item): item is string => Boolean(item))
      .slice(0, 50);
  }
  return writeUserState(username, next);
}
