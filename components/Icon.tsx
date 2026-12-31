import type { SVGProps } from "react";

type IconName =
  | "search"
  | "play"
  | "pause"
  | "plus"
  | "check"
  | "download"
  | "arrowLeft"
  | "arrowRight"
  | "home"
  | "list"
  | "clock"
  | "info"
  | "volume"
  | "mute"
  | "fullscreen"
  | "fullscreenExit"
  | "settings"
  | "share"
  | "shareNodes"
  | "people"
  | "heart"
  | "close"
  | "chevronLeft"
  | "chevronRight"
  | "chevronDown"
  | "film"
  | "tv"
  | "sparkles"
  | "live"
  | "captions"
  | "skip"
  | "globe"
  | "user";

const PATHS: Record<IconName, string> = {
  search: "M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16Zm9 2-4.2-4.2",
  play: "M8 5v14l11-7Z",
  pause: "M8 5v14M16 5v14",
  plus: "M12 5v14M5 12h14",
  check: "m5 12 4.5 4.5L19 7",
  download: "M12 3v12M7 10l5 5 5-5M5 21h14",
  arrowLeft: "M19 12H5M11 18l-6-6 6-6",
  arrowRight: "M5 12h14M13 6l6 6-6 6",
  home: "m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z",
  list: "M4 6h16M4 12h16M4 18h16",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v5l3 2",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-11v6M12 7h.01",
  volume: "M5 10v4h3l4 4V6L8 10H5ZM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11",
  mute: "M5 10v4h3l4 4V6L8 10H5ZM16 9l5 6M21 9l-5 6",
  fullscreen: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  fullscreenExit: "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5",
  settings: "M4 6h16M4 12h16M4 18h16M9 4v4M15 10v4M8 16v4",
  share: "M15 5l6 6-6 6M21 11H10a6 6 0 0 0-6 6v2",
  shareNodes: "M18 2.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8ZM6 9.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8ZM18 16.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8ZM8.1 10.9l7.8-4.3M8.1 13.1l7.8 4.3",
  people: "M9 11.2a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 20a6 6 0 0 1 12 0M16 11.2a2.6 2.6 0 1 0 0-5.2M16 14.4a5 5 0 0 1 5 5",
  heart: "M12 20s-7-4.35-7-9.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 7 3.5C19 15.65 12 20 12 20Z",
  close: "M6 6l12 12M18 6 6 18",
  chevronLeft: "m14 6-6 6 6 6",
  chevronRight: "m10 6 6 6-6 6",
  chevronDown: "m6 9 6 6 6-6",
  film: "M4 4h16v16H4ZM8 4v16M16 4v16M4 9h4M4 15h4M16 9h4M16 15h4",
  tv: "M3 6h18v12H3ZM8 21h8M12 18v3",
  sparkles: "m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8ZM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8ZM5 15l.6 1.4L7 17l-1.4.6L5 19l-.6-1.4L3 17l1.4-.6Z",
  live: "M12 13a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9.2 9.2 0 0 0 0 13M18.5 5.5a9.2 9.2 0 0 1 0 13",
  captions: "M3 5h18v14H3ZM7 10h10M7 14h6",
  skip: "M5 5v14l9-7ZM19 5v14",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c3 3.5 3 14 0 18M12 3c-3 3.5-3 14 0 18",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0",
};

export function Icon({
  name,
  size = 18,
  ...props
}: SVGProps<SVGSVGElement> & { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

export type { IconName };
