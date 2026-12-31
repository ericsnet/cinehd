"use client";

import { useCallback, useEffect, useState } from "react";
import type { Lang } from "./i18n";
import { apiUrl } from "./utils";

const BASE = apiUrl("").replace(/\/$/, "");

const VERSION = 1;
const PREFIX = "nodo:";
const EVENT = "nodo:storage";

function ensureVersion(): void {
  try {
    const current = Number(localStorage.getItem(`${PREFIX}v`) || 0);
    if (current !== VERSION) {
      const keys: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (key && key.startsWith(PREFIX) && key !== `${PREFIX}lang`) keys.push(key);
      }
      for (const key of keys) localStorage.removeItem(key);
      localStorage.setItem(`${PREFIX}v`, String(VERSION));
    }
  } catch {}
}

function readJSON<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  ensureVersion();
  try {
    const raw = localStorage.getItem(`${PREFIX}${key}`);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function cleanStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string" && item.length > 0)
    .slice(0, 500);
}

function cleanSourcePref(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (!key || typeof item !== "string") continue;
    out[String(key).slice(0, 160)] = item.slice(0, 160);
  }
  return out;
}

function cleanProgress(value: unknown): Record<string, ProgressEntry> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, ProgressEntry> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!key || !raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const entry = raw as Record<string, unknown>;
    const slug =
      typeof entry.titleSlug === "string" && entry.titleSlug
        ? entry.titleSlug
        : String(key);
    if (!slug) continue;
    const time = Number(entry.time);
    const duration = Number(entry.duration);
    const updatedAt = Number(entry.updatedAt);
    const season = Number(entry.season);
    const episode = Number(entry.episode);
    const type = entry.type === "tv" ? "tv" : "movie";
    const clean: ProgressEntry = {
      titleSlug: slug,
      type,
      titleName:
        typeof entry.titleName === "string" && entry.titleName
          ? entry.titleName
          : slug,
      time: Number.isFinite(time) && time >= 0 ? time : 0,
      duration: Number.isFinite(duration) && duration >= 0 ? duration : 0,
      updatedAt: Number.isFinite(updatedAt) && updatedAt > 0 ? updatedAt : 0,
    };
    if (type === "tv" && Number.isFinite(season) && season > 0) clean.season = season;
    if (type === "tv" && Number.isFinite(episode) && episode > 0) clean.episode = episode;
    if (typeof entry.episodeName === "string" && entry.episodeName) {
      clean.episodeName = entry.episodeName;
    }
    out[slug] = clean;
  }
  return out;
}

function readWatchlist(): string[] {
  return cleanStringArray(readJSON<unknown>("watchlist", []));
}

const SYNC_KEYS = new Set([
  "watchlist",
  "progress",
  "source",
  "history",
  "liveFavorites",
  "liveLast",
]);
let applyingRemote = false;
let hydrationPromise: Promise<void> | null = null;
let stateReady = false;
let syncTimer = 0;
let flushInFlight = false;
let retryDelay = 0;
let pendingPatch: Record<string, unknown> = {};

function scheduleServerSyncFlush(ms: number): void {
  if (typeof window === "undefined") return;
  if (syncTimer) window.clearTimeout(syncTimer);
  syncTimer = window.setTimeout(flushServerSync, ms);
}

function flushServerSync(): void {
  if (typeof window === "undefined") return;
  if (syncTimer) {
    window.clearTimeout(syncTimer);
    syncTimer = 0;
  }
  if (flushInFlight) return;
  const patch = pendingPatch;
  pendingPatch = {};
  if (!Object.keys(patch).length) return;
  flushInFlight = true;
  const finish = (ok: boolean) => {
    flushInFlight = false;
    if (ok) {
      retryDelay = 0;
      if (Object.keys(pendingPatch).length) scheduleServerSyncFlush(250);
      return;
    }
    pendingPatch = { ...patch, ...pendingPatch };
    retryDelay = retryDelay ? Math.min(retryDelay * 2, 30_000) : 2_000;
    scheduleServerSyncFlush(retryDelay);
  };
  try {
    fetch(`${BASE}/api/user/state`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(patch),
      keepalive: true,
    })
      .then((response) => finish(response.ok))
      .catch(() => finish(false));
  } catch {
    finish(false);
  }
}

function scheduleServerSync(key: string, value: unknown): void {
  if (applyingRemote || typeof window === "undefined") return;
  pendingPatch[key] = value;
  if (retryDelay > 0) return;
  scheduleServerSyncFlush(250);
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => flushServerSync());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushServerSync();
  });
}

function writeJSON(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  ensureVersion();
  try {
    localStorage.setItem(`${PREFIX}${key}`, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent(EVENT));
    if (SYNC_KEYS.has(key)) scheduleServerSync(key, value);
  } catch {}
}

async function performServerHydration(): Promise<void> {
  try {
    const response = await fetch(`${BASE}/api/user/state`, {
      cache: "no-store",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return;
    const remote = (await response.json()) as {
      watchlist?: string[];
      progress?: Record<string, ProgressEntry>;
      source?: Record<string, string>;
      history?: string[];
      liveFavorites?: string[];
      liveLast?: string;
      updatedAt?: number;
    };
    applyingRemote = true;
    ensureVersion();
    if (Number(remote.updatedAt || 0) > 0) {
      const localProgress = readProgress();
      const remoteProgress = cleanProgress(remote.progress);
      const mergedProgress: Record<string, ProgressEntry> = { ...remoteProgress };
      for (const [slug, entry] of Object.entries(localProgress)) {
        const existing = mergedProgress[slug];
        if (!existing || Number(entry.updatedAt || 0) > Number(existing.updatedAt || 0)) {
          mergedProgress[slug] = entry;
        }
      }
      localStorage.setItem(`${PREFIX}watchlist`, JSON.stringify(cleanStringArray(remote.watchlist)));
      localStorage.setItem(`${PREFIX}progress`, JSON.stringify(mergedProgress));
      localStorage.setItem(`${PREFIX}source`, JSON.stringify(cleanSourcePref(remote.source)));
      localStorage.setItem(`${PREFIX}history`, JSON.stringify(cleanStringArray(remote.history)));
      if (Array.isArray(remote.liveFavorites)) {
        localStorage.setItem(
          `${PREFIX}liveFavorites`,
          JSON.stringify(cleanStringArray(remote.liveFavorites).slice(0, 300)),
        );
      }
      if (typeof remote.liveLast === "string") {
        localStorage.setItem(`${PREFIX}liveLast`, JSON.stringify(remote.liveLast.slice(0, 64)));
      }
      window.dispatchEvent(new CustomEvent(EVENT));
      applyingRemote = false;
      const remoteProgressStamp = JSON.stringify(remoteProgress);
      if (JSON.stringify(mergedProgress) !== remoteProgressStamp) {
        scheduleServerSync("progress", mergedProgress);
      }
    } else {
      applyingRemote = false;
      const localState = {
        watchlist: readWatchlist(),
        progress: readProgress(),
        source: readSourcePref(),
        history: readSearchHistory(),
        liveFavorites: readLiveFavorites(),
        liveLast: readLiveLastChannel(),
      };
      if (
        localState.watchlist.length ||
        Object.keys(localState.progress).length ||
        Object.keys(localState.source).length ||
        localState.history.length ||
        localState.liveFavorites.length ||
        localState.liveLast
      ) {
        pendingPatch = { ...localState };
        flushServerSync();
      }
    }
  } catch {
    applyingRemote = false;
  }
}

export function hydrateServerState(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (!hydrationPromise) {
    hydrationPromise = performServerHydration()
      .catch(() => {})
      .finally(() => {
        stateReady = true;
        window.dispatchEvent(new CustomEvent(EVENT));
      });
  }
  return hydrationPromise;
}

export function isServerStateReady(): boolean {
  return typeof window === "undefined" || stateReady;
}

export async function ensureServerStateHydrated(): Promise<void> {
  await hydrateServerState();
}

function subscribe(cb: () => void): () => void {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

export interface ProgressEntry {
  titleSlug: string;
  type: "movie" | "tv";
  titleName: string;
  season?: number;
  episode?: number;
  episodeName?: string;
  time: number;
  duration: number;
  updatedAt: number;
}

export function useWatchlist(): {
  ids: string[];
  has: (slug: string) => boolean;
  toggle: (slug: string) => void;
} {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    const load = () => setIds(readWatchlist());
    load();
    return subscribe(load);
  }, []);
  const has = useCallback((slug: string) => ids.includes(slug), [ids]);
  const toggle = useCallback((slug: string) => {
    const current = readWatchlist();
    const next = current.includes(slug)
      ? current.filter((item) => item !== slug)
      : [slug, ...current];
    writeJSON("watchlist", next);
  }, []);
  return { ids, has, toggle };
}

export function readLiveFavorites(): string[] {
  return cleanStringArray(readJSON<unknown>("liveFavorites", [])).slice(0, 300);
}

export function useLiveFavorites(): {
  ids: string[];
  has: (id: string) => boolean;
  toggle: (id: string) => void;
} {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    const load = () => setIds(readLiveFavorites());
    load();
    return subscribe(load);
  }, []);
  const has = useCallback((id: string) => ids.includes(id), [ids]);
  const toggle = useCallback((id: string) => {
    const current = readLiveFavorites();
    const next = current.includes(id)
      ? current.filter((item) => item !== id)
      : [id, ...current];
    writeJSON("liveFavorites", next.slice(0, 300));
  }, []);
  return { ids, has, toggle };
}

export function readLiveLastChannel(): string {
  const value = readJSON<unknown>("liveLast", "");
  return typeof value === "string" ? value.slice(0, 64) : "";
}

export function saveLiveLastChannel(id: string): void {
  const clean = String(id || "").slice(0, 64);
  if (clean && readLiveLastChannel() !== clean) writeJSON("liveLast", clean);
}

export function readProgress(): Record<string, ProgressEntry> {
  return cleanProgress(readJSON<unknown>("progress", {}));
}

export function saveProgress(entry: ProgressEntry): void {
  const current = readProgress();
  current[entry.titleSlug] = entry;
  writeJSON("progress", current);
}

export function removeProgress(titleSlug: string): void {
  const current = readProgress();
  if (!(titleSlug in current)) return;
  delete current[titleSlug];
  writeJSON("progress", current);
}

export function useProgressMap(): Record<string, ProgressEntry> {
  const [map, setMap] = useState<Record<string, ProgressEntry>>({});
  useEffect(() => {
    const load = () => setMap(readProgress());
    load();
    return subscribe(load);
  }, []);
  return map;
}

export function readSourcePref(): Record<string, string> {
  return cleanSourcePref(readJSON<unknown>("source", {}));
}

export function saveSourcePref(titleSlug: string, source: string): void {
  const current = readSourcePref();
  current[titleSlug] = source;
  writeJSON("source", current);
}

export function readSearchHistory(): string[] {
  return cleanStringArray(readJSON<unknown>("history", []));
}

export function pushSearchHistory(query: string): void {
  const clean = query.trim();
  if (clean.length < 2) return;
  const current = readSearchHistory().filter((item) => item.toLowerCase() !== clean.toLowerCase());
  writeJSON("history", [clean, ...current].slice(0, 8));
}

export function useLang(): [Lang, (lang: Lang) => void] {
  const [lang, setLang] = useState<Lang>("es");
  useEffect(() => {
    try {
      const stored = localStorage.getItem(`${PREFIX}lang`);
      if (stored === "en" || stored === "es") setLang(stored);
    } catch {}
  }, []);
  const change = useCallback((next: Lang) => {
    setLang(next);
    try {
      localStorage.setItem(`${PREFIX}lang`, next);
      window.dispatchEvent(new CustomEvent("nodo:lang"));
    } catch {}
  }, []);
  useEffect(() => {
    const onChange = () => {
      try {
        const stored = localStorage.getItem(`${PREFIX}lang`);
        if (stored === "en" || stored === "es") setLang(stored);
      } catch {}
    };
    window.addEventListener("nodo:lang", onChange);
    return () => window.removeEventListener("nodo:lang", onChange);
  }, []);
  return [lang, change];
}
