"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { apiUrl } from "@/lib/utils";
import { trailerEmbedUrl, type TrailerSource } from "@/lib/trailersShared";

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

const backgroundVideoStyle: CSSProperties = {
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
  objectFit: "cover",
  border: 0,
  pointerEvents: "none",
};

const backgroundFrameStyle: CSSProperties = {
  position: "absolute",
  top: "50%",
  left: "50%",
  width: "100%",
  height: "56.25vw",
  minHeight: "100%",
  transform: "translate(-50%, -50%)",
  border: 0,
  pointerEvents: "none",
};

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
  const videoRef = useRef<HTMLVideoElement>(null);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [trailer.provider, trailer.id]);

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
          if (!destroyed) void video.play().catch(() => {});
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
    video.muted = mode === "background" ? true : muted;
  }, [muted, mode, trailer.provider, trailer.id]);

  if (failed) return null;

  if (trailer.provider === "youtube") {
    return (
      <iframe
        key={`${trailer.provider}-${trailer.id}`}
        className="trailer-video"
        src={trailerEmbedUrl(trailer, { mode, muted })}
        title={trailer.title || "Tráiler"}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="origin"
        tabIndex={mode === "background" ? -1 : undefined}
        style={mode === "background" ? backgroundFrameStyle : { width: "100%", aspectRatio: "16 / 9", border: 0 }}
      />
    );
  }

  return (
    <video
      ref={videoRef}
      className={mode === "modal" ? "trailer-video" : ""}
      playsInline
      autoPlay
      muted={mode === "background" ? true : muted}
      controls={mode === "modal"}
      style={
        mode === "background"
          ? backgroundVideoStyle
          : { width: "100%", aspectRatio: "16 / 9", border: 0, background: "#000", display: "block" }
      }
      onEnded={() => {
        if (mode !== "background") return;
        const video = videoRef.current;
        if (!video) return;
        try {
          video.currentTime = 0;
          void video.play().catch(() => {});
        } catch {}
      }}
    />
  );
}
