"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiUrl } from "@/lib/utils";
import { trailerEmbedUrl, type TrailerSource } from "@/lib/trailersShared";
import { Icon } from "./Icon";

interface HlsErrorData {
  fatal?: boolean;
  type?: string;
}

interface HlsInstance {
  loadSource(url: string): void;
  attachMedia(video: HTMLVideoElement): void;
  destroy(): void;
  on(event: string, handler: (event: string, data: HlsErrorData) => void): void;
  recoverMediaError(): void;
}

interface HlsConstructor {
  new (config?: Record<string, unknown>): HlsInstance;
  isSupported(): boolean;
  Events: { ERROR: string; MANIFEST_PARSED: string };
}

let hlsPromise: Promise<HlsConstructor | null> | null = null;

function loadHls(): Promise<HlsConstructor | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  const holder = window as Window & { Hls?: HlsConstructor };
  if (holder.Hls) return Promise.resolve(holder.Hls);
  if (!hlsPromise) {
    hlsPromise = new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = apiUrl("/vendor/hls.min.js");
      script.async = true;
      script.onload = () => resolve((window as Window & { Hls?: HlsConstructor }).Hls || null);
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    });
  }
  return hlsPromise;
}

function fmtTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function TrailerPlayer({
  trailer,
  mode,
  muted = false,
  onError,
}: {
  trailer: TrailerSource;
  mode: "background" | "modal";
  muted?: boolean;
  onError?: () => void;
}) {
  const shellRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(trailer.provider === "dailymotion");
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(muted);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    setFailed(false);
    setPlaying(false);
    setLoading(trailer.provider === "dailymotion");
    setCurrentTime(0);
    setDuration(0);
  }, [trailer.provider, trailer.id, mode]);

  useEffect(() => {
    setIsMuted(muted);
  }, [muted, trailer.provider, trailer.id]);

  useEffect(() => {
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  useEffect(() => {
    if (trailer.provider !== "dailymotion") return;
    const video = videoRef.current;
    if (!video) return;
    let destroyed = false;
    let hls: HlsInstance | null = null;
    let mediaRetried = false;
    const fail = () => {
      if (destroyed) return;
      setFailed(true);
      onErrorRef.current?.();
    };
    setLoading(true);
    const url = apiUrl(`/api/trailer/play/${encodeURIComponent(trailer.id)}`);
    void (async () => {
      const HlsCtor = await loadHls();
      if (destroyed) return;
      if (HlsCtor && HlsCtor.isSupported()) {
        const instance = new HlsCtor({
          enableWorker: true,
          lowLatencyMode: false,
          maxBufferLength: 20,
        });
        hls = instance;
        instance.on(HlsCtor.Events.MANIFEST_PARSED, () => {
          if (destroyed) return;
          setLoading(false);
          void video.play().catch(() => {});
        });
        instance.on(HlsCtor.Events.ERROR, (_event, data) => {
          if (destroyed || !data?.fatal) return;
          if (data.type === "mediaError" && !mediaRetried) {
            mediaRetried = true;
            try {
              instance.recoverMediaError();
              return;
            } catch {}
          }
          fail();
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
      fail();
    })();
    const onVideoError = () => fail();
    video.addEventListener("error", onVideoError);
    return () => {
      destroyed = true;
      video.removeEventListener("error", onVideoError);
      if (hls) hls.destroy();
      try {
        video.pause();
        video.removeAttribute("src");
        video.load();
      } catch {}
    };
  }, [trailer.provider, trailer.id]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = isMuted;
  }, [isMuted, mode, trailer.provider, trailer.id]);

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

  if (failed) return null;

  if (trailer.provider === "youtube") {
    const background = mode === "background";
    return (
      <iframe
        key={`${trailer.provider}-${trailer.id}`}
        className={background ? "trailer-video" : "trailer-video"}
        src={trailerEmbedUrl(trailer, { mode, muted })}
        title={trailer.title || "Tráiler"}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="origin"
        tabIndex={background ? -1 : undefined}
        style={
          background
            ? {
                position: "absolute",
                top: "50%",
                left: "50%",
                width: "100%",
                height: "56.25vw",
                minHeight: "100%",
                transform: "translate(-50%, -50%)",
                border: 0,
                pointerEvents: "none",
              }
            : { width: "100%", aspectRatio: "16 / 9", border: 0 }
        }
      />
    );
  }

  const background = mode === "background";
  return (
    <div
      ref={shellRef}
      className={`trailer-player-shell${background ? " is-background" : " is-modal"}${playing ? " is-playing" : ""}`}
    >
      <video
        ref={videoRef}
        className="trailer-player-video"
        playsInline
        autoPlay
        muted={isMuted}
        controls={false}
        onClick={background ? undefined : togglePlay}
        onDoubleClick={background ? undefined : () => void toggleFullscreen()}
        onPlaying={() => {
          setPlaying(true);
          setLoading(false);
        }}
        onPause={() => setPlaying(false)}
        onCanPlay={() => setLoading(false)}
        onWaiting={() => {
          if (playing) setLoading(true);
        }}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime || 0)}
        onDurationChange={(event) => setDuration(event.currentTarget.duration || 0)}
        onEnded={() => {
          if (!background) {
            setPlaying(false);
            return;
          }
          const video = videoRef.current;
          if (!video) return;
          try {
            video.currentTime = 0;
            void video.play().catch(() => {});
          } catch {}
        }}
      />

      {!background ? (
        <>
          {loading && !failed ? (
            <div className="trailer-player-loading" role="status">
              <span className="trailer-player-spinner" aria-hidden="true" />
              <span>Cargando tráiler…</span>
            </div>
          ) : null}

          {!playing && !loading ? (
            <button
              type="button"
              className="trailer-player-bigplay"
              onClick={togglePlay}
              aria-label="Reproducir tráiler"
              title="Reproducir"
            >
              <Icon name="play" size={26} />
            </button>
          ) : null}

          <div className="trailer-player-controls">
            <input
              className="trailer-player-seek"
              type="range"
              min={0}
              max={Number.isFinite(duration) && duration > 0 ? duration : 0}
              step={0.1}
              value={Math.min(currentTime, duration || 0)}
              onChange={(event) => {
                const value = Number(event.target.value);
                const video = videoRef.current;
                if (!video) return;
                video.currentTime = value;
                setCurrentTime(value);
              }}
              aria-label="Progreso del tráiler"
            />
            <div className="trailer-player-row">
              <button
                type="button"
                className="trailer-player-btn trailer-player-btn-main"
                onClick={togglePlay}
                aria-label={playing ? "Pausa" : "Reproducir"}
                title={playing ? "Pausa" : "Reproducir"}
              >
                <Icon
                  key={playing ? "pause" : "play"}
                  name={playing ? "pause" : "play"}
                  size={16}
                  className="pd-icon-swap"
                />
              </button>
              <span className="trailer-player-time">
                {fmtTime(currentTime)} / {fmtTime(duration)}
              </span>
              <span className="trailer-player-spacer" />
              <button
                type="button"
                className="trailer-player-btn"
                onClick={() => setIsMuted((value) => !value)}
                aria-label={isMuted ? "Activar sonido" : "Silenciar"}
                title={isMuted ? "Activar sonido" : "Silenciar"}
              >
                <Icon
                  key={isMuted ? "mute" : "volume"}
                  name={isMuted ? "mute" : "volume"}
                  size={16}
                  className="pd-icon-swap"
                />
              </button>
              <button
                type="button"
                className="trailer-player-btn"
                onClick={() => void toggleFullscreen()}
                aria-label={fullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
                title={fullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
              >
                <Icon name={fullscreen ? "fullscreenExit" : "fullscreen"} size={16} />
              </button>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
