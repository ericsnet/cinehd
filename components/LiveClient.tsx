"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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

function ChannelLogo({ channel, size = "md" }: { channel: LiveChannel; size?: "sm" | "md" }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={`live-logo live-logo-${size}`} aria-hidden="true">
      {channel.logo && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={apiUrl(channel.logo)}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="live-logo-fallback">{initialsOf(channel.name)}</span>
      )}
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
  const [status, setStatus] = useState<"loading" | "playing" | "error">("loading");
  const [message, setMessage] = useState("");
  const [playing, setPlaying] = useState(false);
  const [levels, setLevels] = useState<HlsLevel[]>([]);
  const [level, setLevel] = useState(-1);
  const [fullscreen, setFullscreen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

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
            void video.play().catch(() => {});
          });
          instance.on(HlsCtor.Events.ERROR, (_event, data) => {
            if (destroyed || !data?.fatal) return;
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
          video.src = url;
          void video.play().catch(() => {});
          return;
        }
        fail("Este navegador no puede reproducir HLS.");
      })();
    } else {
      video.src = url;
      void video.play().catch(() => {});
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

  const unmuteLabel = "Activar sonido";

  return (
    <div ref={shellRef} className="live-player">
      <div className="live-player-stage">
        {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
        <video
          ref={videoRef}
          className="live-video"
          playsInline
          autoPlay
          muted={muted}
          onClick={togglePlay}
          onPlaying={() => {
            setStatus("playing");
            setPlaying(true);
          }}
          onPause={() => setPlaying(false)}
          onError={() => {
            if (!channel.hls) setStatus("error");
            setMessage("No se pudo cargar la señal.");
          }}
        />

        <div className="live-player-top">
          <span className="live-badge">
            <i aria-hidden="true" />
            En directo
          </span>
          <span className="live-player-name">{channel.name}</span>
          {channel.quality ? <span className="live-chip">{channel.quality}</span> : null}
          {channel.geoBlocked ? <span className="live-chip live-chip-warn">Geo-bloqueado</span> : null}
        </div>

        {status === "loading" ? (
          <div className="live-player-state" role="status">
            <span className="live-spinner" aria-hidden="true" />
            <span>Conectando con la señal…</span>
          </div>
        ) : null}

        {status === "error" ? (
          <div className="live-player-state is-error" role="alert">
            <strong>Sin señal</strong>
            <span>{message || "Este canal no está disponible ahora mismo."}</span>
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

        {muted && status !== "error" ? (
          <button type="button" className="live-unmute" onClick={unmute}>
            <Icon name="volume" size={16} />
            {unmuteLabel}
          </button>
        ) : null}

        <div className="live-player-controls">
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
          <span className="live-spacer" />
          {levels.length > 1 ? (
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

  useEffect(() => {
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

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
    if (!allowed || selectedId || !channels.length) return;
    const last = readLiveLastChannel();
    if (last && channels.some((channel) => channel.id === last)) {
      router.replace(`/directo?c=${encodeURIComponent(last)}`, { scroll: false });
    }
  }, [allowed, channels, router, selectedId]);

  useEffect(() => {
    if (!allowed || !selectedChannel) return;
    saveLiveLastChannel(selectedChannel.id);
  }, [allowed, selectedChannel]);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const channel of channels) {
      for (const label of channel.categories) {
        counts.set(label, (counts.get(label) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"))
      .map(([label]) => label);
  }, [channels]);

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    return channels.filter((channel) => {
      if (onlyFavorites && !favorites.ids.includes(channel.id)) return false;
      if (category !== "Todos" && !channel.categories.includes(category)) return false;
      if (!q) return true;
      return normalize(`${channel.name} ${channel.categories.join(" ")}`).includes(q);
    });
  }, [category, channels, favorites.ids, onlyFavorites, query]);

  const selectChannel = useCallback(
    (id: string) => {
      saveLiveLastChannel(id);
      router.replace(`/directo?c=${encodeURIComponent(id)}`, { scroll: false });
    },
    [router],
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
      <main className="live-page live-locked-page">
        <section className="live-locked">
          <div className="live-locked-signal" aria-hidden="true">
            <span />
            <span />
            <span />
            <Icon name="live" size={34} />
          </div>
          <p className="live-kicker">Canal privado · Acceso anticipado</p>
          <h1>{t("liveTv")}</h1>
          <p className="live-locked-copy">
            La señal de TV en directo todavía no está abierta. Solo el creador puede sintonizarla por ahora.
          </p>
          <span className="live-locked-code">SEÑAL — SIN PERMISO</span>
        </section>
      </main>
    );
  }

  const slot = selectedChannel ? guide[selectedChannel.id] : undefined;
  const nowProgram = slot?.now || null;
  const nextProgram = slot?.next || null;
  const programProgress =
    nowProgram && nowMs > 0
      ? Math.max(0, Math.min(100, ((nowMs - nowProgram.start) / (nowProgram.stop - nowProgram.start)) * 100))
      : 0;

  return (
    <main className="live-page">
      <header className="live-head">
        <div>
          <p className="live-kicker">TV en directo · España</p>
          <h1>{t("liveTv")}</h1>
        </div>
        <div className="live-head-meta">
          <span className="live-badge live-badge-head">
            <i aria-hidden="true" />
            En emisión
          </span>
          <span className="live-count">{channels.length} canales</span>
        </div>
      </header>

      <div className="live-layout">
        <section className="live-stage-column" aria-label="Reproductor de TV en directo">
          {selectedChannel ? (
            <LivePlayer
              key={selectedChannel.id}
              channel={selectedChannel}
              muted={muted}
              onMutedChange={setMuted}
              onPrev={() => zap(-1)}
              onNext={() => zap(1)}
            />
          ) : (
            <div className="live-player live-player-empty">
              <div className="live-player-stage">
                <div className="live-empty">
                  <span className="live-empty-icon">
                    <Icon name="live" size={30} />
                  </span>
                  <strong>Elige un canal para sintonizar</strong>
                  <span>Selecciona una señal de la lista o usa el último canal que viste.</span>
                </div>
              </div>
            </div>
          )}

          <div className="live-now-card">
            <div className="live-now-head">
              <span className="live-kicker">{selectedChannel ? selectedChannel.name : "Sin canal"}</span>
              {nowProgram ? (
                <span className="live-now-time">
                  {formatClock(nowProgram.start)} — {formatClock(nowProgram.stop)}
                </span>
              ) : null}
            </div>
            {selectedChannel ? (
              nowProgram ? (
                <>
                  <h2 className="live-now-title">{nowProgram.title}</h2>
                  <div className="live-now-progress" aria-hidden="true">
                    <i style={{ transform: `scaleX(${programProgress / 100})` }} />
                  </div>
                  <p className="live-next">
                    <span className="live-next-tag">A continuación</span>
                    {nextProgram ? (
                      <>
                        <strong>{nextProgram.title}</strong>
                        <span>{formatClock(nextProgram.start)}</span>
                      </>
                    ) : (
                      <span>Sin más programación en la guía.</span>
                    )}
                  </p>
                </>
              ) : (
                <p className="live-no-guide">Sin guía para este canal.</p>
              )
            ) : (
              <p className="live-no-guide">Selecciona un canal para ver qué están emitiendo.</p>
            )}
          </div>
        </section>

        <aside className="live-browser" aria-label="Canales de TV en directo">
          <div className="live-browser-head">
            <h2>Canales</h2>
            <span className="live-count">{filtered.length}</span>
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

          <div className="live-list">
            {channelsQuery.isLoading ? (
              Array.from({ length: 8 }).map((_, index) => (
                <div className="live-row live-row-skeleton" key={index}>
                  <span className="live-logo live-logo-md" />
                  <span className="live-row-main">
                    <i />
                    <i />
                  </span>
                </div>
              ))
            ) : filtered.length === 0 ? (
              <div className="live-list-empty">
                <strong>Ningún canal coincide</strong>
                <span>Prueba con otra categoría o búsqueda.</span>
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
                          {channel.name}
                          {channel.quality ? <em>{channel.quality}</em> : null}
                        </span>
                        <span className="live-row-sub">
                          {channelSlot?.now ? channelSlot.now.title : channel.category}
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
