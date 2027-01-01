export interface TrailerSource {
  provider: "dailymotion" | "youtube";
  id: string;
  lang?: string;
  title?: string;
  thumbnail?: string;
}

export function trailerEmbedUrl(
  trailer: TrailerSource,
  options: { mode: "background" | "modal"; muted?: boolean },
): string {
  const background = options.mode === "background";
  const muted = options.muted ?? background;
  if (trailer.provider === "dailymotion") {
    const params = new URLSearchParams({
      autoplay: "1",
      mute: muted ? "1" : "0",
      controls: background ? "0" : "1",
      "queue-enable": "false",
      "ui-start-screen-info": "false",
      "ui-logo": "false",
      related: "0",
    });
    if (background) params.set("loop", "1");
    return `https://www.dailymotion.com/embed/video/${encodeURIComponent(trailer.id)}?${params.toString()}`;
  }
  if (background) {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    return `https://www.youtube.com/embed/${encodeURIComponent(trailer.id)}?autoplay=1&mute=${muted ? 1 : 0}&controls=0&loop=1&playlist=${encodeURIComponent(trailer.id)}&playsinline=1&modestbranding=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(origin)}`;
  }
  return `https://www.youtube.com/embed/${encodeURIComponent(trailer.id)}?autoplay=1&playsinline=1&rel=0`;
}
