"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { apiUrl } from "@/lib/utils";
import { useLang, useLiveFavorites, readLiveLastChannel, saveLiveLastChannel } from "@/lib/client";
import { translate } from "@/lib/i18n";
import { Icon } from "./Icon";
import { Select } from "./Select";

interface LiveChannel {
  id: string;
  name: string;
  tvgId: string;
  category: string;
  categories: string[];
  hls: boolean;
  geoBlocked: boolean;
  not24h: boolean;
  quality: string | null;
  logo: string | null;
}

interface LiveProgram {
  start: number;
  stop: number;
  title: string;
}

interface LiveSlot {
  now: LiveProgram | null;
  next: LiveProgram | null;
}

interface ChannelListResponse {
  items: LiveChannel[];
  updatedAt: number;
}

interface GuideResponse {
  updatedAt: number;
  items: Record<string, LiveSlot>;
}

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

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function initialsOf(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  if (!words.length) return "TV";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function formatClock(value: number): string {
  try {
    return new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" }).format(value);
  } catch {
    return "";
  }
}

function programProgressFor(program: LiveProgram | null, nowMs: number): number {
  if (!program || nowMs <= 0 || program.stop <= program.start) return 0;
  return Math.max(0, Math.min(100, ((nowMs - program.start) / (program.stop - program.start)) * 100));
}

const FEATURED_NAMES = [
  "la 1",
  "la 2",
  "antena 3",
  "telecinco",
  "cuatro",
  "lasexta",
  "24h",
  "teledeporte",
  "clan",
  "neox",
  "nova",
  "mega",
  "fdf",
  "energy",
  "divinity",
  "dmax",
  "atreseries",
  "real madrid tv",
];

function pickFeatured(channels: LiveChannel[]): LiveChannel[] {
  const chosen: LiveChannel[] = [];
  const used = new Set<string>();
  for (const wanted of FEATURED_NAMES) {
    if (chosen.length >= 8) break;
    const exact = channels.find((channel) => normalize(channel.name) === wanted);
    const partial =
      exact ||
      channels.find((channel) => {
        const name = normalize(channel.name);
        if (!name.startsWith(`${wanted} `)) return false;
        // Evita variantes territoriales o internacionales si existe algo mejor.
        return !/\b(canarias|catalunya|cataluna|internacional|europe|europa|mobil|móvil)\b/.test(name);
      });
    const picked = partial || channels.find((channel) => normalize(channel.name).startsWith(`${wanted} `));
    if (picked && !used.has(picked.id)) {
      used.add(picked.id);
      chosen.push(picked);
    }
  }
  if (chosen.length < 6) {
    for (const channel of channels) {
      if (chosen.length >= 8) break;
      if (used.has(channel.id)) continue;
      if (!channel.categories.some((label) => label === "General" || label === "Noticias")) continue;
      used.add(channel.id);
      chosen.push(channel);
    }
  }
  return chosen;
}

function ChannelLogo({ channel, size = "md" }: { channel: LiveChannel; size?: "sm" | "md" }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const showImage = Boolean(channel.logo) && !failed;
  const hasLogo = showImage && loaded;
  return (
    <span className={`live-logo live-logo-${size}${hasLogo ? " has-logo" : ""}`} aria-hidden="true">
      <span className="live-logo-fallback">{initialsOf(channel.name)}</span>
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={apiUrl(channel.logo || "")}
          alt=""
          loading="lazy"
          decoding="async"
          className={loaded ? "is-loaded" : undefined}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      ) : null}
    </span>
  );
}

function LivePlayer({
  channel,
  muted,
  onMutedChange,
  onPrev,
  onNext,
}: {
  channel: LiveChannel;
  muted: boolean;
  onMutedChange: (muted: boolean) => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<HlsInstance | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const hiddenAtDownRef = useRef(false);
  const nativeHlsRef = useRef(false);
  const [status, setStatus] = useState<"loading" | "playing" | "error">("loading");
  const [message, setMessage] = useState("");
  const [playing, setPlaying] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [levels, setLevels] = useState<HlsLevel[]>([]);
  const [level, setLevel] = useState(-1);
  const [fullscreen, setFullscreen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const controlsTimeout = 3200;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = muted;
  }, [muted, channel.id]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let destroyed = false;
    let hls: HlsInstance | null = null;
    let networkRetries = 0;
    let mediaRetries = 0;
    nativeHlsRef.current = false;
    setStatus("loading");
    setMessage("");
    setPlaying(false);
    setLevels([]);
    setLevel(-1);
    const url = apiUrl(`/api/live/stream/${channel.id}`);

    const fail = (text: string) => {
      if (destroyed) return;
      setStatus("error");
      setMessage(text);
      setPlaying(false);
    };

    const startPlayback = () => {
      const result = video.play();
      if (result && typeof result.catch === "function") {
        result.catch(() => {
          if (destroyed) return;
          // Autoplay bloqueado (p. ej. tras activar el sonido): deja el
          // reproductor listo con los controles visibles para pulsar play.
          setStatus("playing");
          setPlaying(false);
          setControlsVisible(true);
        });
      }
    };

    if (channel.hls) {
      void (async () => {
        const HlsCtor = await loadHls();
        if (destroyed) return;
        if (HlsCtor && HlsCtor.isSupported()) {
          const instance = new HlsCtor({
            enableWorker: true,
            lowLatencyMode: false,
            backBufferLength: 30,
            maxBufferLength: 18,
            liveSyncDurationCount: 3,
            manifestLoadingTimeOut: 15000,
            fragLoadingTimeOut: 25000,
          });
          hls = instance;
          hlsRef.current = instance;
          instance.on(HlsCtor.Events.MANIFEST_PARSED, () => {
            if (destroyed) return;
            setLevels(
              (instance.levels || []).map((item) => ({
                height: item.height,
                bitrate: item.bitrate,
                name: item.name,
              })),
            );
            startPlayback();
          });
          instance.on(HlsCtor.Events.ERROR, (_event, data) => {
            if (destroyed || !data?.fatal) return;
            const details = String(data.details || "");
            const manifestError = details.startsWith("manifestLoad") || details === "manifestParsingError";
            if (manifestError) {
              fail("No se pudo conectar con la señal de este canal.");
              return;
            }
            if (data.type === "networkError" && networkRetries < 2) {
              networkRetries += 1;
              try {
                instance.startLoad();
                return;
              } catch {}
            }
            if (data.type === "mediaError" && mediaRetries < 1) {
              mediaRetries += 1;
              try {
                instance.recoverMediaError();
                return;
              } catch {}
            }
            fail("La señal se ha cortado o no está disponible.");
          });
          instance.loadSource(url);
          instance.attachMedia(video);
          return;
        }
        if (video.canPlayType("application/vnd.apple.mpegurl")) {
          nativeHlsRef.current = true;
          video.src = url;
          startPlayback();
          return;
        }
        fail("Este navegador no puede reproducir HLS.");
      })();
    } else {
      video.src = url;
      startPlayback();
    }

    return () => {
      destroyed = true;
      if (hls) hls.destroy();
      if (hlsRef.current === hls) hlsRef.current = null;
      try {
        video.pause();
        video.removeAttribute("src");
        video.load();
      } catch {}
    };
  }, [channel.id, channel.hls, reloadKey]);

  useEffect(() => {
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current != null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleHide = useCallback(
    function schedule() {
      clearHideTimer();
      if (status !== "playing" || !playing) return;
      hideTimerRef.current = window.setTimeout(() => {
        hideTimerRef.current = null;
        const active = document.activeElement as HTMLElement | null;
        const keyboardFocus =
          Boolean(active) && Boolean(shellRef.current?.contains(active as Node)) && Boolean(active?.matches(":focus-visible"));
        if (keyboardFocus) {
          schedule();
          return;
        }
        setControlsVisible(false);
      }, controlsTimeout);
    },
    [clearHideTimer, controlsTimeout, playing, status],
  );

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    scheduleHide();
  }, [scheduleHide]);

  useEffect(() => {
    setControlsVisible(true);
    scheduleHide();
  }, [scheduleHide]);

  useEffect(() => () => clearHideTimer(), [clearHideTimer]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play().catch(() => {});
    else video.pause();
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const shell = shellRef.current;
    if (!shell) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await shell.requestFullscreen();
    } catch {}
  }, []);

  const unmute = () => {
    onMutedChange(false);
    const video = videoRef.current;
    if (video) {
      video.muted = false;
      if (video.paused) void video.play().catch(() => {});
    }
  };

  const onSurfacePointerDown = () => {
    if (!controlsVisible) {
      hiddenAtDownRef.current = true;
      window.setTimeout(() => {
        hiddenAtDownRef.current = false;
      }, 600);
    }
    revealControls();
  };

  const onSurfacePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch") return;
    revealControls();
  };

  const onVideoClick = () => {
    if (hiddenAtDownRef.current) {
      hiddenAtDownRef.current = false;
      return;
    }
    if (status !== "playing") return;
    togglePlay();
  };

  const onShellKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    revealControls();
    if (status !== "playing") return;
    if (event.key === " " || event.key === "k" || event.key === "K") {
      event.preventDefault();
      togglePlay();
    } else if (event.key === "m" || event.key === "M") {
      event.preventDefault();
      onMutedChange(!muted);
    } else if (event.key === "f" || event.key === "F") {
      event.preventDefault();
      void toggleFullscreen();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      onPrev();
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      onNext();
    }
  };

  const controlsHidden = status === "playing" && !controlsVisible;
  const unmuteLabel = "Activar sonido";

  return (
    <div
      ref={shellRef}
      className="live-player"
      data-status={status}
      data-playing={playing ? "true" : "false"}
      data-controls={controlsHidden ? "hidden" : "visible"}
      role="region"
      aria-label={`Reproductor de ${channel.name}`}
      tabIndex={0}
      onPointerDownCapture={onSurfacePointerDown}
      onPointerMove={onSurfacePointerMove}
      onPointerCancel={() => {
        hiddenAtDownRef.current = false;
      }}
      onKeyDown={onShellKeyDown}
      onFocus={revealControls}
    >
      <div className="live-player-stage">
        {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
        <video
          ref={videoRef}
          className="live-video"
          playsInline
          autoPlay
          muted={muted}
          onClick={onVideoClick}
          onPlaying={() => {
            setStatus("playing");
            setPlaying(true);
          }}
          onPause={() => setPlaying(false)}
          onError={() => {
            if (!channel.hls || nativeHlsRef.current) {
              setStatus("error");
              setMessage("No se pudo cargar la señal.");
              setPlaying(false);
            }
          }}
        />

        <div className="live-player-top">
          <span className="live-badge">
            <i aria-hidden="true" />
            En directo
          </span>
          <span className="live-player-name" title={channel.name}>
            {channel.name}
          </span>
          {channel.quality || channel.geoBlocked ? (
            <span className="live-player-tags">
              {channel.quality ? <span className="live-chip">{channel.quality}</span> : null}
              {channel.geoBlocked ? <span className="live-chip live-chip-warn">Geo-bloqueado</span> : null}
            </span>
          ) : null}
        </div>

        {status === "loading" ? (
          <div className="live-player-state" role="status">
            <span className="live-spinner" aria-hidden="true" />
            <span className="live-state-copy">Conectando con la señal…</span>
          </div>
        ) : null}

        {status === "error" ? (
          <div className="live-player-state is-error" role="alert">
            <strong>Sin señal</strong>
            <span className="live-state-copy">{message || "Este canal no está disponible ahora mismo."}</span>
            <div className="live-player-state-actions">
              <button type="button" className="live-btn live-btn-primary" onClick={() => setReloadKey((value) => value + 1)}>
                Reintentar
              </button>
              <button type="button" className="live-btn" onClick={onNext}>
                Siguiente canal
              </button>
            </div>
          </div>
        ) : null}

        {status === "playing" ? (
          <>
            {muted ? (
              <button type="button" className="live-unmute" onClick={unmute}>
                <Icon name="volume" size={16} />
                {unmuteLabel}
              </button>
            ) : null}

            <div className="live-player-controls">
              <div className="live-controls-group">
                <button type="button" className="live-ctrl" onClick={onPrev} aria-label="Canal anterior" title="Canal anterior">
                  <Icon name="chevronLeft" size={18} />
                </button>
                <button
                  type="button"
                  className="live-ctrl live-ctrl-main"
                  onClick={togglePlay}
                  aria-label={playing ? "Pausa" : "Reproducir"}
                  title={playing ? "Pausa" : "Reproducir"}
                >
                  <Icon key={playing ? "pause" : "play"} name={playing ? "pause" : "play"} size={18} className="pd-icon-swap" />
                </button>
                <button type="button" className="live-ctrl" onClick={onNext} aria-label="Canal siguiente" title="Canal siguiente">
                  <Icon name="chevronRight" size={18} />
                </button>
              </div>
              <span className="live-spacer" />
              <div className="live-controls-group live-controls-right">
                {levels.length > 1 ? (
                  <Select
                    variant="inline"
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
                    className="live-quality"
                  />
                ) : null}
                <button
                  type="button"
                  className="live-ctrl"
                  onClick={() => onMutedChange(!muted)}
                  aria-label={muted ? "Activar sonido" : "Silenciar"}
                  title={muted ? "Activar sonido" : "Silenciar"}
                >
                  <Icon key={muted ? "mute" : "volume"} name={muted ? "mute" : "volume"} size={17} className="pd-icon-swap" />
                </button>
                <button
                  type="button"
                  className="live-ctrl"
                  onClick={() => void toggleFullscreen()}
                  aria-label={fullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
                  title={fullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
                >
                  <Icon name={fullscreen ? "fullscreenExit" : "fullscreen"} size={17} />
                </button>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

export function LiveClient({ allowed }: { allowed: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [lang] = useLang();
  const t = (key: string) => translate(lang, key);
  const selectedId = searchParams.get("c") || "";
  const favorites = useLiveFavorites();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Todos");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [muted, setMuted] = useState(true);
  const [nowMs, setNowMs] = useState(0);
  const [lastId, setLastId] = useState("");
  const stageRef = useRef<HTMLElement>(null);
  const browserRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!allowed) return;
    const syncLast = () => setLastId(readLiveLastChannel());
    syncLast();
    window.addEventListener("nodo:storage", syncLast);
    window.addEventListener("storage", syncLast);
    return () => {
      window.removeEventListener("nodo:storage", syncLast);
      window.removeEventListener("storage", syncLast);
    };
  }, [allowed]);

  const channelsQuery = useQuery<ChannelListResponse>({
    queryKey: ["live-channels"],
    queryFn: async () => {
      const response = await fetch(apiUrl("/api/live/channels"), { cache: "no-store" });
      if (!response.ok) throw new Error("channels failed");
      return (await response.json()) as ChannelListResponse;
    },
    enabled: allowed,
    staleTime: 5 * 60 * 1000,
  });

  const guideQuery = useQuery<GuideResponse>({
    queryKey: ["live-guide"],
    queryFn: async () => {
      const response = await fetch(apiUrl("/api/live/guide"), { cache: "no-store" });
      if (!response.ok) throw new Error("guide failed");
      return (await response.json()) as GuideResponse;
    },
    enabled: allowed,
    staleTime: 60_000,
    refetchInterval: (query) => (query.state.data?.updatedAt ? 120_000 : 8_000),
  });

  const channels = useMemo(() => channelsQuery.data?.items || [], [channelsQuery.data]);
  const guide = guideQuery.data?.items || {};
  const selectedChannel = useMemo(
    () => channels.find((channel) => channel.id === selectedId) || null,
    [channels, selectedId],
  );

  useEffect(() => {
    if (!allowed || !selectedChannel) return;
    saveLiveLastChannel(selectedChannel.id);
    setLastId(selectedChannel.id);
  }, [allowed, selectedChannel]);

  useEffect(() => {
    if (!allowed || channelsQuery.isLoading || !selectedId || selectedChannel || !channels.length) return;
    router.replace("/directo", { scroll: false });
  }, [allowed, channels.length, channelsQuery.isLoading, router, selectedChannel, selectedId]);

  useEffect(() => {
    const list = listRef.current;
    if (!list || !selectedChannel) return;
    const row = list.querySelector<HTMLElement>(".live-row.is-active");
    if (!row) return;
    const listRect = list.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    if (rowRect.top < listRect.top + 4) {
      list.scrollTop -= listRect.top + 4 - rowRect.top;
    } else if (rowRect.bottom > listRect.bottom - 4) {
      list.scrollTop += rowRect.bottom - (listRect.bottom - 4);
    }
  }, [selectedChannel]);

  const categoryStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const channel of channels) {
      for (const label of channel.categories) {
        if (!label) continue;
        counts.set(label, (counts.get(label) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"))
      .map(([label, count]) => ({ label, count }));
  }, [channels]);

  const categories = useMemo(() => categoryStats.map((item) => item.label), [categoryStats]);

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    return channels.filter((channel) => {
      if (onlyFavorites && !favorites.ids.includes(channel.id)) return false;
      if (category !== "Todos" && !channel.categories.includes(category)) return false;
      if (!q) return true;
      return normalize(`${channel.name} ${channel.categories.join(" ")}`).includes(q);
    });
  }, [category, channels, favorites.ids, onlyFavorites, query]);

  const favoriteChannels = useMemo(() => {
    const byId = new Map(channels.map((channel) => [channel.id, channel]));
    return favorites.ids
      .map((id) => byId.get(id))
      .filter((channel): channel is LiveChannel => Boolean(channel));
  }, [channels, favorites.ids]);

  const lastChannel = useMemo(
    () => channels.find((channel) => channel.id === lastId) || null,
    [channels, lastId],
  );

  const featuredChannels = useMemo(() => pickFeatured(channels), [channels]);

  const scrollToPlayer = useCallback(() => {
    if (typeof window === "undefined") return;
    if (!window.matchMedia("(max-width: 1024px)").matches) return;
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        stageRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }, []);

  const selectChannel = useCallback(
    (id: string) => {
      saveLiveLastChannel(id);
      setLastId(id);
      router.replace(`/directo?c=${encodeURIComponent(id)}`, { scroll: false });
      scrollToPlayer();
    },
    [router, scrollToPlayer],
  );

  const clearFilters = useCallback(() => {
    setQuery("");
    setCategory("Todos");
    setOnlyFavorites(false);
  }, []);

  const exploreCategory = useCallback(
    (label: string) => {
      setCategory(label);
      setOnlyFavorites(false);
      if (typeof window !== "undefined" && window.matchMedia("(max-width: 1024px)").matches) {
        window.requestAnimationFrame(() => {
          browserRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      }
    },
    [],
  );

  const currentIndex = selectedChannel
    ? channels.findIndex((channel) => channel.id === selectedChannel.id)
    : -1;
  const zap = useCallback(
    (direction: 1 | -1) => {
      if (!channels.length) return;
      const base = currentIndex >= 0 ? currentIndex : 0;
      const next = (base + direction + channels.length) % channels.length;
      selectChannel(channels[next].id);
    },
    [channels, currentIndex, selectChannel],
  );

  if (!allowed) {
    return (
      <main className="page-wrap page-main live-page live-locked-page">
        <section className="live-locked">
          <span className="live-locked-icon" aria-hidden="true">
            <Icon name="live" size={30} />
          </span>
          <p className="live-kicker">
            <i className="live-dot" aria-hidden="true" />
            Suscripción requerida
          </p>
          <h1 className="page-title">{t("liveTv")}</h1>
          <p className="live-locked-copy">
            La TV en directo está disponible con la suscripción de Directo o con el plan que incluye
            Sin anuncios + Directo.
          </p>
          <a className="live-locked-cta" href="/shop/peliculas">
            Ver planes
          </a>
          <span className="live-locked-code">Canales españoles · Favoritos · Guía</span>
        </section>
      </main>
    );
  }

  const slot = selectedChannel ? guide[selectedChannel.id] : undefined;
  const nowProgram = slot?.now || null;
  const nextProgram = slot?.next || null;
  const programProgress = programProgressFor(nowProgram, nowMs);
  const hasActiveFilter = Boolean(query.trim()) || onlyFavorites || category !== "Todos";
  const countLabel = channelsQuery.isLoading
    ? "Cargando…"
    : channelsQuery.isError && channels.length === 0
      ? "Sin conexión"
      : `${channels.length} ${channels.length === 1 ? "canal" : "canales"}`;
  const lastSlot = lastChannel ? guide[lastChannel.id] : undefined;
  const featuredTitle = !lastChannel && favoriteChannels.length === 0 ? "Empieza por aquí" : "Canales destacados";

  return (
    <main className="page-wrap page-main live-page">
      <header className="live-head">
        <div className="live-head-copy">
          <p className="kicker">TV en directo · España</p>
          <h1 className="page-title">{t("liveTv")}</h1>
        </div>
        <div className="live-head-meta">
          <span className="live-badge live-badge-head">
            <i aria-hidden="true" />
            En emisión
          </span>
          <span className="live-count">{countLabel}</span>
        </div>
      </header>

      <div className="live-layout">
        <section ref={stageRef} className="live-stage-column" aria-label="Reproductor de TV en directo">
          {selectedChannel ? (
            <>
              <LivePlayer
                key={selectedChannel.id}
                channel={selectedChannel}
                muted={muted}
                onMutedChange={setMuted}
                onPrev={() => zap(-1)}
                onNext={() => zap(1)}
              />

              <div className="live-now-card">
                <div className="live-now-head">
                  <div className="live-now-channel">
                    <ChannelLogo channel={selectedChannel} size="sm" />
                    <div className="live-now-info">
                      <span className="live-kicker">Ahora · {selectedChannel.name}</span>
                      <h2 className="live-now-title">
                        {nowProgram ? nowProgram.title : "Sin guía disponible"}
                      </h2>
                    </div>
                  </div>
                  {nowProgram ? (
                    <span className="live-now-time">
                      {formatClock(nowProgram.start)} – {formatClock(nowProgram.stop)}
                    </span>
                  ) : null}
                </div>

                <div
                  className="live-now-progress"
                  role="progressbar"
                  aria-label="Progreso del programa actual"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(programProgress)}
                >
                  <i style={{ transform: `scaleX(${programProgress / 100})` }} />
                </div>

                <p className="live-next">
                  <span className="live-next-tag">A continuación</span>
                  {nextProgram ? (
                    <>
                      <strong>{nextProgram.title}</strong>
                      <span className="live-next-time">{formatClock(nextProgram.start)}</span>
                    </>
                  ) : (
                    <span>{nowProgram ? "Sin más programación en la guía." : "No hay guía disponible para este canal."}</span>
                  )}
                </p>
              </div>
            </>
          ) : (
            <section className="live-landing" aria-label="Elegir un canal">
              <div className="live-landing-intro">
                <p className="live-kicker">
                  <i className="live-dot" aria-hidden="true" />
                  En directo
                </p>
                <h2>Elige un canal para empezar</h2>
                <p>
                  Canales españoles en emisión. Marca tus favoritos con el corazón y vuelve a ellos cuando quieras.
                </p>
              </div>

              {lastChannel ? (
                <button type="button" className="live-resume" onClick={() => selectChannel(lastChannel.id)}>
                  <ChannelLogo channel={lastChannel} size="md" />
                  <span className="live-resume-main">
                    <span className="live-resume-tag">Último canal</span>
                    <strong>{lastChannel.name}</strong>
                    <span className="live-resume-sub">
                      {lastSlot?.now ? lastSlot.now.title : lastChannel.category}
                    </span>
                  </span>
                  <span className="live-resume-play" aria-hidden="true">
                    <Icon name="play" size={16} fill="currentColor" />
                  </span>
                </button>
              ) : null}

              {favoriteChannels.length > 0 ? (
                <div className="live-landing-block">
                  <div className="live-landing-block-head">
                    <h3>Favoritos</h3>
                    <span>{favoriteChannels.length}</span>
                  </div>
                  <div className="live-pick-grid">
                    {favoriteChannels.slice(0, 6).map((channel) => {
                      const channelSlot = guide[channel.id];
                      return (
                        <button
                          type="button"
                          key={channel.id}
                          className="live-pick"
                          onClick={() => selectChannel(channel.id)}
                        >
                          <ChannelLogo channel={channel} size="sm" />
                          <span className="live-pick-main">
                            <strong>{channel.name}</strong>
                            <span>{channelSlot?.now ? channelSlot.now.title : channel.category}</span>
                          </span>
                          <span className="live-pick-play" aria-hidden="true">
                            <Icon name="play" size={12} fill="currentColor" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div className="live-landing-block">
                <div className="live-landing-block-head">
                  <h3>{channelsQuery.isLoading ? "Canales destacados" : featuredTitle}</h3>
                  {!channelsQuery.isLoading && featuredChannels.length > 0 ? (
                    <span>{featuredChannels.length}</span>
                  ) : null}
                </div>
                {channelsQuery.isLoading ? (
                  <div className="live-pick-grid">
                    {Array.from({ length: 6 }).map((_, index) => (
                      <span className="live-pick-skeleton" key={index} aria-hidden="true" />
                    ))}
                  </div>
                ) : channelsQuery.isError && channels.length === 0 ? (
                  <div className="live-landing-error">
                    <strong>No se pudo cargar la lista de canales</strong>
                    <span>Comprueba la conexión e inténtalo de nuevo.</span>
                    <button type="button" className="live-btn" onClick={() => void channelsQuery.refetch()}>
                      Reintentar
                    </button>
                  </div>
                ) : (
                  <div className="live-pick-grid">
                    {featuredChannels.map((channel) => {
                      const channelSlot = guide[channel.id];
                      return (
                        <button
                          type="button"
                          key={channel.id}
                          className="live-pick"
                          onClick={() => selectChannel(channel.id)}
                        >
                          <ChannelLogo channel={channel} size="sm" />
                          <span className="live-pick-main">
                            <strong>{channel.name}</strong>
                            <span>{channelSlot?.now ? channelSlot.now.title : channel.category}</span>
                          </span>
                          <span className="live-pick-play" aria-hidden="true">
                            <Icon name="play" size={12} fill="currentColor" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {categoryStats.length > 0 ? (
                <div className="live-landing-block">
                  <div className="live-landing-block-head">
                    <h3>Explorar por categoría</h3>
                  </div>
                  <div className="live-cat-grid">
                    {categoryStats.slice(0, 8).map((item) => (
                      <button
                        type="button"
                        key={item.label}
                        className="live-chip-btn"
                        onClick={() => exploreCategory(item.label)}
                      >
                        {item.label}
                        <span className="live-chip-n">{item.count}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </section>
          )}
        </section>

        <aside ref={browserRef} className="live-browser" aria-label="Canales de TV en directo">
          <div className="live-browser-head">
            <h2>Canales</h2>
            <span className="live-count">{channelsQuery.isLoading ? "…" : filtered.length}</span>
          </div>

          <div className="live-search">
            <Icon name="search" size={16} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar canal…"
              aria-label="Buscar canal"
            />
            {query ? (
              <button type="button" onClick={() => setQuery("")} aria-label="Limpiar búsqueda">
                <Icon name="close" size={14} />
              </button>
            ) : null}
          </div>

          <div className="live-chips" role="group" aria-label="Categorías">
            <button
              type="button"
              className={`live-chip-btn${category === "Todos" ? " is-active" : ""}`}
              onClick={() => setCategory("Todos")}
            >
              Todos
            </button>
            <button
              type="button"
              className={`live-chip-btn live-chip-fav${onlyFavorites ? " is-active" : ""}`}
              onClick={() => setOnlyFavorites((value) => !value)}
              aria-pressed={onlyFavorites}
            >
              <Icon name="heart" size={13} fill={onlyFavorites ? "currentColor" : "none"} />
              Favoritos
            </button>
            {categories.map((label) => (
              <button
                key={label}
                type="button"
                className={`live-chip-btn${category === label ? " is-active" : ""}`}
                onClick={() => setCategory(label)}
              >
                {label}
              </button>
            ))}
          </div>

          <div ref={listRef} className="live-list" role="list" aria-label="Lista de canales">
            {channelsQuery.isLoading ? (
              Array.from({ length: 8 }).map((_, index) => (
                <div className="live-row live-row-skeleton" key={index} aria-hidden="true">
                  <span className="live-logo live-logo-md" />
                  <span className="live-row-main">
                    <i />
                    <i />
                  </span>
                </div>
              ))
            ) : channelsQuery.isError && channels.length === 0 ? (
              <div className="live-list-empty">
                <strong>No se pudo cargar la lista</strong>
                <span>Comprueba la conexión e inténtalo de nuevo.</span>
                <button type="button" className="live-btn" onClick={() => void channelsQuery.refetch()}>
                  Reintentar
                </button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="live-list-empty">
                <strong>Ningún canal coincide</strong>
                <span>Prueba con otra categoría o búsqueda.</span>
                {hasActiveFilter ? (
                  <button type="button" className="live-btn" onClick={clearFilters}>
                    Limpiar filtros
                  </button>
                ) : null}
              </div>
            ) : (
              filtered.map((channel) => {
                const active = channel.id === selectedChannel?.id;
                const fav = favorites.has(channel.id);
                const channelSlot = guide[channel.id];
                return (
                  <div
                    key={channel.id}
                    className={`live-row${active ? " is-active" : ""}`}
                    role="listitem"
                  >
                    <button
                      type="button"
                      className="live-row-pick"
                      onClick={() => selectChannel(channel.id)}
                      aria-current={active ? "true" : undefined}
                    >
                      <ChannelLogo channel={channel} />
                      <span className="live-row-main">
                        <span className="live-row-name">
                          <span className="live-row-title">{channel.name}</span>
                          {channel.quality ? <em>{channel.quality}</em> : null}
                        </span>
                        <span className="live-row-sub">
                          {channelSlot?.now
                            ? `${formatClock(channelSlot.now.start)} · ${channelSlot.now.title}`
                            : channel.category}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`live-fav${fav ? " is-on" : ""}`}
                      onClick={() => favorites.toggle(channel.id)}
                      aria-label={fav ? `Quitar ${channel.name} de favoritos` : `Añadir ${channel.name} a favoritos`}
                      aria-pressed={fav}
                    >
                      <Icon name="heart" size={16} fill={fav ? "currentColor" : "none"} />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
