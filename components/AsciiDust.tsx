"use client";

const DUST = [
  "  +        .       +          .        +   ",
  "       +        .        +         .       ",
  "  .        +         .        +        .   ",
  "        .        +        .         +      ",
  "  +        .        +         .        +   ",
];

export function AsciiDust() {
  return (
    <pre
      aria-hidden="true"
      className="pointer-events-none select-none overflow-hidden whitespace-pre font-mono text-[11px] leading-5 text-white/[0.08]"
      style={{ animation: "asciiDrift 26s linear infinite" }}
    >
      {DUST.join("\n")}
    </pre>
  );
}
