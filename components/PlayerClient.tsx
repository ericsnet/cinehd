"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Episode, FileStatus, SourceItem, Title } from "@/lib/types";
import { apiUrl } from "@/lib/utils";
import { BINGEAPI_ORIGIN, bingeApiPlayerUrl, isBingeApiUrl } from "@/lib/bingeapi";
import {
  ensureServerStateHydrated,
  readProgress,
  removeProgress,
  saveProgress,
  saveSourcePref,
  useLang,
} from "@/lib/client";
import { translate } from "@/lib/i18n";
import { Icon } from "./Icon";
import { Select } from "./Select";

interface HlsLevel {
  height?: number;
  bitrate?: number;
  name?: string;
}

interface HlsErrorData {
  fatal?: boolean;
  type?: string;
  details?: string;
}

interface HlsInstance {
  loadSource(url: string): void;
  attachMedia(video: HTMLVideoElement): void;
  destroy(): void;
  on(event: string, handler: (event: string, data: HlsErrorData) => void): void;
  levels: HlsLevel[];
  currentLevel: number;
  nextLevel: number;
  recoverMediaError(): void;
  startLoad(): void;
}

interface HlsConstructor {
  new (config?: Record<string, unknown>): HlsInstance;
  isSupported(): boolean;
  Events: { ERROR: string; MANIFEST_PARSED: string };
}

function loadHls(): Promise<HlsConstructor | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  const holder = window as Window & { Hls?: HlsConstructor };
  if (holder.Hls) return Promise.resolve(holder.Hls);
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = apiUrl("/vendor/hls.min.js");
    script.async = true;
    script.onload = () => resolve((window as Window & { Hls?: HlsConstructor }).Hls || null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });
}

function fmtTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function PlayerClient({
  type,
  slug,
  allowPopups = true,
}: {
  type: "movie" | "tv";
  slug: string;
  allowPopups?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [lang] = useLang();
  const t = (key: string) => translate(lang, key);
  const videoRef = useRef<HTMLVideoElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<HlsInstance | null>(null);
  const hideTimerRef = useRef<number>(0);
  const lastSavedRef = useRef(0);
  const embedTimeRef = useRef(0);
  const embedDurationRef = useRef(0);
  const embedReadyRef = useRef(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const pendingSeekRef = useRef<number | null>(null);
  const embedSeekAttemptsRef = useRef(0);
  const failedSourcesRef = useRef<Set<string>>(new Set());

  const season = Number(searchParams.get("s") || 1) || 1;
  const episode = Number(searchParams.get("e") || 1) || 1;
  const embedSeasonRef = useRef(season);
  const embedEpisodeRef = useRef(episode);

  const [stateReady, setStateReady] = useState(false);
  const [failedTick, setFailedTick] = useState(0);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [levels, setLevels] = useState<HlsLevel[]>([]);
  const [level, setLevel] = useState(-1);
  const [hint, setHint] = useState("");
  const [sourceNotice, setSourceNotice] = useState("");
  const [allFailed, setAllFailed] = useState(false);
  const [nextCountdown, setNextCountdown] = useState<number | null>(null);
  const [subsEnabled, setSubsEnabled] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);
  const hintTimerRef = useRef<number>(0);

  const titleQuery = useQuery<Title>({
    queryKey: ["title", slug],
    queryFn: async () => {
      const response = await fetch(apiUrl(`/api/titles/${encodeURIComponent(slug)}`));
      if (!response.ok) throw new Error("notfound");
      return (await response.json()) as Title;
    },
  });

  const filesQuery = useQuery<FileStatus>({
    queryKey: ["files", slug],
    queryFn: async () => {
      const response = await fetch(apiUrl("/api/files/0"));
      if (!response.ok) return { local: false, quality: null, langs: [], subs: [], downloading: false };
      return (await response.json()) as FileStatus;
    },
  });

  const title = titleQuery.data;

  useEffect(() => {
    let alive = true;
    ensureServerStateHydrated()
      .catch(() => {})
      .finally(() => {
        if (alive) setStateReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const getSavedEmbedProgress = useCallback(() => {
    if (!title || !stateReady) return null;
    const progress = readProgress()[title.slug];
    if (!progress) return null;
    const sameEpisode =
      title.type !== "tv" || (progress.season === season && progress.episode === episode);
    if (!sameEpisode) return null;
    const time = Number(progress.time) || 0;
    const duration = Number(progress.duration) || 0;
    if (time <= 5) return null;
    if (duration > 0 && time >= duration - 10) return null;
    return { time, duration };
  }, [title, season, episode, stateReady]);

  const sourcesQuery = useQuery<SourceItem[]>({
    queryKey: ["sources", title?.tmdbId, type, season, episode],
    queryFn: async () => {
      if (!title) return [];
      const params = new URLSearchParams({
        tmdb: String(title.tmdbId),
        type,
      });
      if (type === "tv") {
        params.set("season", String(season));
        params.set("episode", String(episode));
      }
      const response = await fetch(`${apiUrl("/api/sources")}?${params.toString()}`);
      if (!response.ok) return [];
      const data: unknown = await response.json();
      return Array.isArray(data) ? (data as SourceItem[]) : [];
    },
    enabled: Boolean(title),
  });

  const episodesQuery = useQuery<{ episodes: Episode[] }>({
    queryKey: ["season", slug, season],
    queryFn: async () => {
      const response = await fetch(apiUrl(`/api/titles/${encodeURIComponent(slug)}/season/${season}`));
      if (!response.ok) return { episodes: [] };
      return (await response.json()) as { episodes: Episode[] };
    },
    enabled: type === "tv" && Boolean(title),
  });

  const allSources = useMemo(
    () => (sourcesQuery.data || []).filter((source) => source.url),
    [sourcesQuery.data],
  );
  const availableSources = useMemo(
    () => allSources.filter((source) => !failedSourcesRef.current.has(source.source)),
    [allSources, failedTick],
  );
  const requestedSource = searchParams.get("source") || "";
  const selectedSource = useMemo(() => {
    if (!availableSources.length) return null;
    const fromParam = availableSources.find((source) => source.source === requestedSource);
    if (fromParam) return fromParam;
    return availableSources[0];
  }, [availableSources, requestedSource]);

  const isEmbed = Boolean(selectedSource && /embed/i.test(selectedSource.kind || ""));
  const party = searchParams.get("party") || "";
  const sendEmbedSeek = useCallback(
    (target: number) => {
      const frame = iframeRef.current;
      if (!frame?.contentWindow || !selectedSource) return;
      if (selectedSource.url.includes("beamcube.top")) {
        frame.contentWindow.postMessage(
          { player: "beamcube", command: "seek", time: target },
          "*",
        );
      } else if (selectedSource.url.includes("vidarium.st")) {
        frame.contentWindow.postMessage(
          { type: "vidarium", cmd: "seek", value: target },
          "*",
        );
      } else if (isBingeApiUrl(selectedSource.url)) {
        frame.contentWindow.postMessage(
          { source: "bingeapi_player_command", command: "seek", value: target },
          BINGEAPI_ORIGIN,
        );
      }
    },
    [selectedSource],
  );
  const embedUrl = useMemo(() => {
    if (!selectedSource || !isEmbed || !stateReady) return "";
    if (isBingeApiUrl(selectedSource.url)) {
      return bingeApiPlayerUrl(selectedSource.url, type);
    }
    try {
      const url = new URL(selectedSource.url);
      if (party) url.searchParams.set("party", party.slice(0, 120));
      url.searchParams.set("color", "c9f24d");
      url.searchParams.set("autoplay", "1");
      const saved = getSavedEmbedProgress();
      const startAt = saved ? String(Math.floor(saved.time)) : "0";
      if (selectedSource.url.includes("beamcube.top")) {
        // Posición explícita: evita que el reproductor use su propio progreso
        // guardado y arrastre el tiempo del episodio anterior.
        url.searchParams.set("start", startAt);
      } else if (selectedSource.url.includes("vidarium.st")) {
        // `t` desactiva su reanudación interna (localStorage) y fija el inicio.
        url.searchParams.set("t", startAt);
      }
      return url.toString();
    } catch {
      return selectedSource.url;
    }
  }, [selectedSource, isEmbed, party, getSavedEmbedProgress, stateReady, type]);

  const maybeSeekEmbed = useCallback(() => {
    // Si el iframe ya cambió de episodio pero la URL todavía no se ha
    // actualizado, no aplicar el tiempo guardado del episodio anterior.
    if (type === "tv" && (embedSeasonRef.current !== season || embedEpisodeRef.current !== episode)) {
      return;
    }
    const pending = pendingSeekRef.current;
    const saved = getSavedEmbedProgress();
    const target = pending != null ? pending : saved?.time ?? 0;
    if (!Number.isFinite(target) || target <= 5) return;
    pendingSeekRef.current = target;
    sendEmbedSeek(target);
  }, [getSavedEmbedProgress, sendEmbedSeek, type, season, episode]);

  const currentEpisode = episodesQuery.data?.episodes.find(
    (item) => item.episodeNumber === episode,
  );
  const nextEpisode = episodesQuery.data?.episodes.find(
    (item) => item.episodeNumber === episode + 1,
  );

  const playerUrl = useCallback(
    (nextSeason: number, nextEpisodeNumber: number) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("s", String(nextSeason));
      params.set("e", String(nextEpisodeNumber));
      return `/ver/${type}/${slug}?${params.toString()}`;
    },
    [searchParams, type, slug],
  );

  const flashHint = useCallback((text: string) => {
    setHint(text);
    window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => setHint(""), 1200);
  }, []);

  const showControls = useCallback(() => {
    setControlsVisible(true);
    window.clearTimeout(hideTimerRef.current);
    if (isEmbed) return;
    hideTimerRef.current = window.setTimeout(() => setControlsVisible(false), 3000);
  }, [isEmbed]);

  useEffect(() => {
    if (!isEmbed) return;
    window.clearTimeout(hideTimerRef.current);
    setControlsVisible(true);
  }, [isEmbed]);

  const saveNow = useCallback(
    (force = false) => {
      const video = videoRef.current;
      if (!video || !title) return;
      const now = Date.now();
      if (!force && now - lastSavedRef.current < 5000) return;
      if (!Number.isFinite(video.duration) || video.duration <= 0) return;
      lastSavedRef.current = now;
      saveProgress({
        titleSlug: title.slug,
        type: title.type,
        titleName: title.title,
        season: title.type === "tv" ? season : undefined,
        episode: title.type === "tv" ? episode : undefined,
        episodeName: currentEpisode?.name,
        time: video.currentTime,
        duration: video.duration,
        updatedAt: now,
      });
    },
    [title, season, episode, currentEpisode],
  );

  const saveEmbedProgress = useCallback(
    (force = false) => {
      if (!title) return;
      const time = embedTimeRef.current;
      if (!Number.isFinite(time) || time <= 0) return;
      const now = Date.now();
      if (!force && now - lastSavedRef.current < 5000) return;
      const totalDuration =
        Number.isFinite(embedDurationRef.current) && embedDurationRef.current > 0
          ? embedDurationRef.current
          : 0;
      if (totalDuration > 0 && time >= totalDuration - 15) {
        removeProgress(title.slug);
        return;
      }
      lastSavedRef.current = now;
      const saveSeason = title.type === "tv" ? embedSeasonRef.current || season : undefined;
      const saveEpisode = title.type === "tv" ? embedEpisodeRef.current || episode : undefined;
      const episodeName =
        title.type === "tv" && saveSeason === season && saveEpisode === episode
          ? currentEpisode?.name
          : undefined;
      saveProgress({
        titleSlug: title.slug,
        type: title.type,
        titleName: title.title,
        season: saveSeason,
        episode: saveEpisode,
        episodeName,
        time,
        duration: totalDuration,
        updatedAt: now,
      });
    },
    [title, season, episode, currentEpisode],
  );
  useEffect(() => {
    if (!isEmbed) return;
    return () => {
      saveEmbedProgress(true);
    };
  }, [isEmbed, selectedSource, saveEmbedProgress]);

  useEffect(() => {
    const flushProgress = () => {
      if (isEmbed) saveEmbedProgress(true);
      else saveNow(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushProgress();
    };
    const onOffline = () => flushProgress();
    window.addEventListener("pagehide", flushProgress);
    window.addEventListener("beforeunload", flushProgress);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flushProgress);
      window.removeEventListener("beforeunload", flushProgress);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isEmbed, saveEmbedProgress, saveNow]);

  useEffect(() => {
    if (!isEmbed || !stateReady) return;
    embedSeasonRef.current = season;
    embedEpisodeRef.current = episode;
    embedTimeRef.current = 0;
    embedDurationRef.current = 0;
    embedReadyRef.current = false;
    embedSeekAttemptsRef.current = 0;
    lastSavedRef.current = 0;
    setCurrentTime(0);
    setDuration(0);
    setPlaying(false);
    setNextCountdown(null);
    const saved = getSavedEmbedProgress();
    pendingSeekRef.current = saved?.time ?? null;
    if (title && type === "tv") {
      const stored = readProgress()[title.slug];
      const sameEpisode = stored && stored.season === season && stored.episode === episode;
      if (!sameEpisode) {
        // El episodio nuevo pasa a ser el actual desde el primer momento, con
        // tiempo 0, para que «Continuar» no siga apuntando al episodio viejo.
        saveProgress({
          titleSlug: title.slug,
          type: "tv",
          titleName: title.title,
          season,
          episode,
          episodeName: currentEpisode?.name,
          time: 0,
          duration: 0,
          updatedAt: Date.now(),
        });
      }
    }
  }, [isEmbed, selectedSource, slug, season, episode, getSavedEmbedProgress, stateReady, title, type]);

  const markFailed = useCallback(
    (sourceName: string) => {
      if (!sourceName) return;
      failedSourcesRef.current.add(sourceName);
      setFailedTick((value) => value + 1);
      setSourceNotice(t("sourceFailed"));
      window.setTimeout(() => setSourceNotice(""), 2600);
    },
    [t],
  );

  const tryNextSource = useCallback(() => {
    const current = selectedSource;
    if (!current) return;
    const remaining = allSources.filter(
      (source) => !failedSourcesRef.current.has(source.source),
    );
    if (remaining.length <= 1 && remaining[0]?.source === current.source) {
      failedSourcesRef.current.add(current.source);
      setFailedTick((value) => value + 1);
      setAllFailed(true);
      return;
    }
    markFailed(current.source);
  }, [allSources, markFailed, selectedSource, t]);

  useEffect(() => {
    setAllFailed(false);
    setSourceNotice("");
    failedSourcesRef.current = new Set();
    setFailedTick((value) => value + 1);
    return () => {
      window.clearTimeout(hideTimerRef.current);
      window.clearTimeout(hintTimerRef.current);
    };
  }, [slug, season, episode]);

  useEffect(() => {
    if (!stateReady) return;
    if (isEmbed) {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      return;
    }
    const video = videoRef.current;
    if (!video || !selectedSource) return;
    let destroyed = false;
    const cleanupHls = () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
    cleanupHls();

    const url = selectedSource.url;
    const isHls =
      /\.m3u8(?:$|\?)/i.test(url) || /hls/i.test(selectedSource.kind || "");
    saveSourcePref(slug, selectedSource.source);

    const resume = () => {
      const progress = readProgress()[slug];
      if (!progress) return;
      const sameEpisode =
        title?.type !== "tv" ||
        (progress.season === season && progress.episode === episode);
      if (sameEpisode && progress.time > 5 && progress.time < (progress.duration || Infinity) - 10) {
        try {
          video.currentTime = progress.time;
        } catch {}
      }
    };
    video.addEventListener("loadedmetadata", resume, { once: true });

    if (!isHls) {
      video.src = url;
      video.load();
      void video.play().catch(() => {});
      return () => {
        destroyed = true;
        video.removeEventListener("loadedmetadata", resume);
        cleanupHls();
        video.removeAttribute("src");
        video.load();
      };
    }

    let cancelled = false;
    void (async () => {
      const Hls = await loadHls();
      if (cancelled || destroyed) return;
      if (!Hls || !Hls.isSupported()) {
        // Safari y algunos navegadores reproducen HLS de forma nativa.
        video.src = url;
        video.load();
        void video.play().catch(() => {});
        return;
      }
      const hls = new Hls({ enableWorker: true, lowLatencyMode: false });
      hlsRef.current = hls;
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        if (data.type === "mediaError") {
          try {
            hls.recoverMediaError();
            return;
          } catch {}
        }
        tryNextSource();
      });
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setLevels(hls.levels || []);
        void video.play().catch(() => {});
      });
      hls.loadSource(url);
      hls.attachMedia(video);
    })();

    return () => {
      cancelled = true;
      destroyed = true;
      video.removeEventListener("loadedmetadata", resume);
      cleanupHls();
      video.removeAttribute("src");
      video.load();
    };
  }, [selectedSource, slug, season, episode, title?.type, tryNextSource, isEmbed, stateReady]);

  useEffect(() => {
    if (!isEmbed) return;
    const onMessage = (event: MessageEvent) => {
      const frame = iframeRef.current;
      if (!frame || event.source !== frame.contentWindow) return;
      const fromVidarium = event.origin === "https://vidarium.st";
      const fromBeamcube = event.origin === "https://embed.beamcube.top";
      const fromBinge = event.origin === BINGEAPI_ORIGIN;
      if (!fromVidarium && !fromBeamcube && !fromBinge) return;
      const data = event.data as {
        source?: string;
        type?: string;
        player?: string;
        event?: string;
        info?: unknown;
        time?: number;
        duration?: number;
        season?: number;
        episode?: number;
      } | null;
      if (!data) return;
      if (fromVidarium && data.type !== "vidarium") return;
      if (fromBeamcube && data.player !== "beamcube") return;
      if (fromBinge && data.source !== "bingeapi_player") return;

      const eventName = String(data.event || "");
      const errorEvent =
        eventName === "error" ||
        eventName === "failed" ||
        eventName === "fatal" ||
        Boolean((data as { error?: unknown }).error);
      const nextSeason = Number(data.season);
      const nextEpisodeNumber = Number(data.episode);
      if (
        type === "tv" &&
        Number.isFinite(nextSeason) &&
        nextSeason > 0 &&
        Number.isFinite(nextEpisodeNumber) &&
        nextEpisodeNumber > 0 &&
        (nextSeason !== embedSeasonRef.current || nextEpisodeNumber !== embedEpisodeRef.current)
      ) {
        if (!embedReadyRef.current) {
          // Mensaje tardío del episodio anterior mientras carga el nuevo.
          if (nextSeason !== season || nextEpisodeNumber !== episode) return;
        }
        saveEmbedProgress(true);
        embedSeasonRef.current = nextSeason;
        embedEpisodeRef.current = nextEpisodeNumber;
        embedTimeRef.current = 0;
        embedDurationRef.current = 0;
        embedReadyRef.current = false;
        pendingSeekRef.current = null;
        setCurrentTime(0);
        setDuration(0);
        setNextCountdown(null);
        if (title) {
          // El episodio nuevo pasa a ser el actual con tiempo 0 de inmediato.
          saveProgress({
            titleSlug: title.slug,
            type: "tv",
            titleName: title.title,
            season: nextSeason,
            episode: nextEpisodeNumber,
            time: 0,
            duration: 0,
            updatedAt: Date.now(),
          });
        }
        const currentParams = new URLSearchParams(window.location.search);
        if (
          Number(currentParams.get("s") || 1) !== nextSeason ||
          Number(currentParams.get("e") || 1) !== nextEpisodeNumber
        ) {
          const params = new URLSearchParams(window.location.search);
          params.set("s", String(nextSeason));
          params.set("e", String(nextEpisodeNumber));
          router.replace(`/ver/${type}/${slug}?${params.toString()}`);
        }
        // No usar el tiempo/duración de este mensaje: puede ser del episodio anterior.
        return;
      }

      // Mientras la URL no refleje el episodio real del iframe, ignorar
      // mensajes: evita guardar o buscar tiempos del episodio anterior.
      if (type === "tv" && (embedSeasonRef.current !== season || embedEpisodeRef.current !== episode)) {
        return;
      }

      const readyOnlyEvent = eventName === "ready" || eventName === "loadedmetadata";
      const bingeReadyEvent =
        fromBinge &&
        !embedReadyRef.current &&
        (eventName === "serverchange" ||
          eventName === "duration" ||
          eventName === "play" ||
          eventName === "time" ||
          eventName === "seek");
      const readyEvent = readyOnlyEvent || bingeReadyEvent;
      if (!embedReadyRef.current && !readyEvent && !errorEvent) return;

      let time = Number(data.time);
      let duration = Number(data.duration);
      if (fromBinge) {
        if (eventName === "time" || eventName === "seek") time = Number(data.info);
        else time = NaN;
        duration = eventName === "duration" ? Number(data.info) : NaN;
      }
      if (Number.isFinite(duration) && duration > 0) {
        embedDurationRef.current = duration;
        setDuration(duration);
      }
      if (Number.isFinite(time) && time >= 0) {
        const pending = pendingSeekRef.current;
        const waitingSeek =
          !errorEvent && pending !== null && eventName === "time" && Math.abs(time - pending) > 10;
        const zeroOnError = errorEvent && time <= 0 && embedTimeRef.current > 0;
        if (!waitingSeek && !zeroOnError) {
          embedTimeRef.current = time;
          setCurrentTime(time);
          if (
            pending !== null &&
            (eventName === "seeked" || eventName === "seek" || Math.abs(time - pending) <= 5)
          ) {
            pendingSeekRef.current = null;
          }
        }
      }

      if (readyEvent) {
        embedReadyRef.current = true;
        if (fromBinge && pendingSeekRef.current !== null) {
          if (embedSeekAttemptsRef.current < 4) {
            embedSeekAttemptsRef.current += 1;
            maybeSeekEmbed();
          }
        } else {
          maybeSeekEmbed();
        }
        if (readyOnlyEvent) return;
      }
      if (errorEvent) {
        // Un error del iframe no debe borrar el último tiempo bueno: se guarda
        // antes de que el reproductor se quede sin señal.
        setPlaying(false);
        if (title) {
          saveEmbedProgress(true);
        }
        if (fromBinge) {
          const info = String(data.info ?? "").toLowerCase();
          if (
            /(all servers|no sources|could not be found|not found|not available|unavailable|no streams)/.test(
              info,
            )
          ) {
            tryNextSource();
          }
        }
        return;
      }
      if (fromBinge && pendingSeekRef.current !== null && embedReadyRef.current) {
        if (
          (eventName === "time" || eventName === "duration" || eventName === "serverchange") &&
          embedSeekAttemptsRef.current < 4
        ) {
          embedSeekAttemptsRef.current += 1;
          maybeSeekEmbed();
        }
      }
      if (eventName === "play") {
        setPlaying(true);
        showControls();
      } else if (eventName === "pause") {
        setPlaying(false);
        saveEmbedProgress(true);
      } else if (eventName === "time" || eventName === "seeked" || eventName === "seek") {
        if (title) {
          const totalDuration =
            Number.isFinite(duration) && duration > 0 ? duration : embedDurationRef.current;
          if (totalDuration > 60 && Number.isFinite(time) && time >= totalDuration - 15) {
            removeProgress(title.slug);
          } else {
            saveEmbedProgress(false);
          }
        }
      } else if (eventName === "ended") {
        setPlaying(false);
        if (title) removeProgress(title.slug);
        if (type === "tv" && nextEpisode) setNextCountdown(8);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [
    isEmbed,
    title,
    season,
    episode,
    currentEpisode,
    nextEpisode,
    type,
    showControls,
    maybeSeekEmbed,
    saveEmbedProgress,
    router,
    slug,
    tryNextSource,
  ]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onTime = () => {
      setCurrentTime(video.currentTime);
      const end = video.buffered.length ? video.buffered.end(video.buffered.length - 1) : 0;
      setBufferedEnd(end);
      if (title && video.duration > 0 && video.currentTime >= video.duration - 15) {
        removeProgress(title.slug);
      } else if (Date.now() - lastSavedRef.current >= 5000) {
        saveNow();
      }
    };
    const onDuration = () => setDuration(video.duration || 0);
    const onPlay = () => {
      setPlaying(true);
      showControls();
    };
    const onPause = () => {
      setPlaying(false);
      saveNow(true);
    };
    const onEnded = () => {
      setPlaying(false);
      if (title) removeProgress(title.slug);
      if (type === "tv" && nextEpisode) setNextCountdown(8);
      showControls();
    };
    const onVolume = () => {
      setMuted(video.muted);
      setVolume(video.volume);
    };
    video.addEventListener("timeupdate", onTime);
    video.addEventListener("durationchange", onDuration);
    video.addEventListener("loadedmetadata", onDuration);
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("ended", onEnded);
    video.addEventListener("volumechange", onVolume);
    return () => {
      video.removeEventListener("timeupdate", onTime);
      video.removeEventListener("durationchange", onDuration);
      video.removeEventListener("loadedmetadata", onDuration);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("ended", onEnded);
      video.removeEventListener("volumechange", onVolume);
      saveNow(true);
    };
  }, [nextEpisode, saveNow, showControls, type, title]);

  useEffect(() => {
    if (nextCountdown === null) return;
    if (nextCountdown <= 0) {
      setNextCountdown(null);
      if (nextEpisode) {
        router.push(playerUrl(season, nextEpisode.episodeNumber));
      }
      return;
    }
    const timer = window.setTimeout(() => setNextCountdown((value) => (value === null ? null : value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [nextCountdown, nextEpisode, playerUrl, router, season]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play().catch(() => {});
    else video.pause();
  }, []);

  const seekBy = useCallback(
    (delta: number) => {
      const video = videoRef.current;
      if (!video) return;
      video.currentTime = Math.min(Math.max(0, video.currentTime + delta), video.duration || Infinity);
      showControls();
      flashHint(`${delta > 0 ? "+" : ""}${delta}s`);
    },
    [flashHint, showControls],
  );

  const changeVolume = useCallback(
    (delta: number) => {
      const video = videoRef.current;
      if (!video) return;
      video.volume = Math.min(1, Math.max(0, video.volume + delta));
      video.muted = video.volume === 0;
      showControls();
    },
    [showControls],
  );

  const toggleFullscreen = useCallback(async () => {
    const shell = shellRef.current;
    if (!shell) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await shell.requestFullscreen();
    } catch {}
  }, []);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    showControls();
  }, [showControls]);

  const toggleSubs = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const tracks = video.textTracks;
    const next = !subsEnabled;
    for (let i = 0; i < tracks.length; i += 1) {
      tracks[i].mode = next && i === 0 ? "showing" : "disabled";
    }
    setSubsEnabled(next);
    flashHint(next ? "Subtítulos" : "Sin subtítulos");
  }, [flashHint, subsEnabled]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (event.key === " " || event.code === "Space") {
        event.preventDefault();
        togglePlay();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        seekBy(-5);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        seekBy(5);
      } else if (event.key.toLowerCase() === "j") {
        seekBy(-10);
      } else if (event.key.toLowerCase() === "l") {
        seekBy(10);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        changeVolume(0.05);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        changeVolume(-0.05);
      } else if (event.key.toLowerCase() === "m") {
        toggleMute();
      } else if (event.key.toLowerCase() === "f") {
        void toggleFullscreen();
      } else if (event.key.toLowerCase() === "c") {
        toggleSubs();
      }
      showControls();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [changeVolume, seekBy, showControls, toggleFullscreen, toggleMute, togglePlay, toggleSubs]);

  useEffect(() => {
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const onProgressClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const video = videoRef.current;
    if (!video || !duration) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    video.currentTime = ratio * duration;
    showControls();
  };

  if (titleQuery.isLoading) {
    return (
      <div className="player-shell">
        <div className="player-stage">
          <p className="mono">{t("loading")}</p>
        </div>
      </div>
    );
  }

  if (titleQuery.isError || !title) {
    return (
      <div className="player-shell">
        <div className="player-stage">
          <div className="player-error">
            <h2>{t("errorTitle")}</h2>
            <p>{t("errorHint")}</p>
            <Link href="/" className="btn btn-small">
              {t("backHome")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const detailHref =
    title.type === "movie" ? `/pelicula/${title.slug}` : `/serie/${title.slug}`;
  const noSources = !sourcesQuery.isLoading && (allSources.length === 0 || allFailed);
  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0;
  const bufferPct = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;

  return (
    <div
      ref={shellRef}
      className={`player-shell${controlsVisible ? "" : " controls-hidden"}`}
      onMouseMove={showControls}
      onTouchStart={showControls}
    >
      <div className="player-stage">
        {noSources ? (
          <div className="player-error">
            <h2>{t("noSources")}</h2>
            <p>{t("noSourcesHint")}</p>
            <div style={{ display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn-small"
                onClick={() => {
                  failedSourcesRef.current = new Set();
                  setFailedTick((value) => value + 1);
                  setAllFailed(false);
                  void sourcesQuery.refetch();
                }}
              >
                {t("retry")}
              </button>
              <Link href={detailHref} className="btn btn-small">
                {t("viewDetail")}
              </Link>
              <Link href={`/ver/${title.type}/${title.slug}/sala`} className="btn btn-small btn-ghost">
                {t("watchParty")}
              </Link>
            </div>
          </div>
        ) : isEmbed && embedUrl ? (
          <iframe
            ref={iframeRef}
            className="player-iframe"
            src={embedUrl}
            title={`Reproductor de ${title.title}`}
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
            allowFullScreen
            sandbox={
              isBingeApiUrl(embedUrl)
                ? undefined
                : `allow-scripts allow-same-origin allow-forms allow-presentation${allowPopups ? " allow-popups allow-popups-to-escape-sandbox" : ""}`
            }
            referrerPolicy="origin"
            onLoad={() => {
              if (isBingeApiUrl(embedUrl) && embedSeekAttemptsRef.current < 4) {
                embedSeekAttemptsRef.current += 1;
              }
              maybeSeekEmbed();
            }}
          />
        ) : (
          <video
            ref={videoRef}
            playsInline
            autoPlay
            preload="metadata"
            onClick={togglePlay}
            aria-label={`Reproductor de ${title.title}`}
          />
        )}

        <div className="player-top">
          <Link
            href={detailHref}
            aria-label={t("viewDetail")}
            onClick={() => {
              saveEmbedProgress(true);
              saveNow(true);
            }}
          >
            <Icon name="arrowLeft" size={17} />
            <span>{t("viewDetail")}</span>
          </Link>
          <span className="player-title">
            {title.title}
            {type === "tv" ? ` · T${season} E${episode}` : ""}
          </span>
          <span className="player-spacer" />
          <Link
            href={`/ver/${title.type}/${title.slug}/sala${party ? `?party=${encodeURIComponent(party)}` : ""}`}
            className="player-top-link"
          >
            <Icon name="user" size={15} />
            <span>{t("watchParty")}</span>
          </Link>
          <button
            type="button"
            className="player-top-link"
            onClick={() => {
              saveEmbedProgress(true);
              saveNow(true);
              router.push(detailHref);
            }}
          >
            <Icon name="close" size={15} />
            <span>{t("exitPlayer")}</span>
          </button>
          {selectedSource && !isEmbed ? (
            <a
              href={selectedSource.url}
              download
              aria-label={t("downloadBrowser")}
              title={t("downloadBrowser")}
            >
              <Icon name="download" size={16} />
              <span>{t("download")}</span>
            </a>
          ) : null}
        </div>

        {sourceNotice ? (
          <div className="player-hint visible" role="status" style={{ top: "22%" }}>
            {sourceNotice}
          </div>
        ) : null}
        {hint ? (
          <div className="player-hint visible" role="status">
            {hint}
          </div>
        ) : null}
        <span aria-live="polite" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
          {playing ? "Reproduciendo" : "En pausa"} · {fmtTime(currentTime)} de {fmtTime(duration)}
        </span>

        {nextCountdown !== null && nextEpisode ? (
          <div className="player-next" role="status">
            <span style={{ fontSize: 13 }}>
              {t("nextEpisode")} <strong>{nextCountdown}s</strong>
            </span>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                className="btn btn-small btn-primary"
                onClick={() => {
                  setNextCountdown(null);
                  router.push(playerUrl(season, nextEpisode.episodeNumber));
                }}
              >
                {t("play")}
              </button>
              <button
                type="button"
                className="btn btn-small"
                onClick={() => setNextCountdown(null)}
              >
                {t("cancel")}
              </button>
            </div>
          </div>
        ) : null}

        {!noSources && !isEmbed ? (
          <div className="player-controls">
            <div
              className="player-progress"
              role="slider"
              aria-label="Progreso"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration)}
              aria-valuenow={Math.round(currentTime)}
              onClick={onProgressClick}
              onMouseMove={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                setHoverRatio(Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)));
              }}
              onMouseLeave={() => setHoverRatio(null)}
            >
              <span className="player-buffer" style={{ transform: `scaleX(${bufferPct / 100})` }} />
              <span className="player-played" style={{ transform: `scaleX(${progressPct / 100})` }} />
              <span className="player-progress-thumb" style={{ left: `${progressPct}%` }} />
              {hoverRatio !== null ? (
                <>
                  <span
                    className="player-hover-time"
                    style={{ left: `${hoverRatio * 100}%` }}
                  >
                    {fmtTime(hoverRatio * duration)}
                  </span>
                  <span
                    className="player-progress-thumb"
                    style={{ left: `${hoverRatio * 100}%`, opacity: 1 }}
                  />
                </>
              ) : null}
            </div>
            <div className="player-buttons">
              <button
                type="button"
                className="player-btn"
                onClick={togglePlay}
                aria-label={playing ? "Pausa" : "Reproducir"}
              >
                <Icon key={playing ? "pause" : "play"} name={playing ? "pause" : "play"} size={17} className="pd-icon-swap" />
              </button>
              <button
                type="button"
                className="player-btn"
                onClick={() => seekBy(-10)}
                aria-label="Retroceder 10 segundos"
              >
                <Icon name="arrowLeft" size={16} />
              </button>
              <button
                type="button"
                className="player-btn"
                onClick={() => seekBy(10)}
                aria-label="Avanzar 10 segundos"
              >
                <Icon name="arrowRight" size={16} />
              </button>
              <span className="player-time">
                {fmtTime(currentTime)} / {fmtTime(duration)}
              </span>
              <span className="player-spacer" />
              {levels.length ? (
                <Select
                  variant="field"
                  ariaLabel="Calidad"
                  value={String(level)}
                  onChange={(next) => {
                    const value = Number(next);
                    setLevel(value);
                    if (hlsRef.current) hlsRef.current.currentLevel = value;
                  }}
                  options={[
                    { value: "-1", label: "Auto" },
                    ...levels.map((item, index) => ({
                      value: String(index),
                      label: item.height ? `${item.height}p` : `${Math.round((item.bitrate || 0) / 1000)} kbps`,
                    })),
                  ]}
                  className="player-select"
                />
              ) : null}
              <button type="button" className="player-btn" onClick={toggleMute} aria-label="Silenciar">
                <Icon key={muted ? "mute" : "volume"} name={muted ? "mute" : "volume"} size={16} className="pd-icon-swap" />
              </button>
              <input
                className="player-volume"
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={muted ? 0 : volume}
                onChange={(event) => {
                  const video = videoRef.current;
                  if (!video) return;
                  video.volume = Number(event.target.value);
                  video.muted = video.volume === 0;
                }}
                aria-label="Volumen"
              />
              <button
                type="button"
                className="player-btn"
                onClick={toggleSubs}
                aria-label="Subtítulos"
              >
                <Icon name="captions" size={16} />
              </button>
              <Link
                href={`/ver/${title.type}/${title.slug}/sala`}
                className="player-btn wide"
                title={t("watchParty")}
              >
                <Icon name="user" size={15} />
                <span>{t("watchParty")}</span>
              </Link>
              <button
                type="button"
                className="player-btn"
                onClick={() => void toggleFullscreen()}
                aria-label="Pantalla completa"
              >
                <Icon key={fullscreen ? "fullscreenExit" : "fullscreen"} name={fullscreen ? "fullscreenExit" : "fullscreen"} size={16} className="pd-icon-swap" />
              </button>
            </div>
          </div>
        ) : null}
      </div>
      <span className="sr-only" style={{ display: "none" }}>{t("shortcuts")}</span>
    </div>
  );
}
