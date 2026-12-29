export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function hashHue(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 360;
  }
  return hash;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind") || "poster";
  const seed = (url.searchParams.get("seed") || "proxyhd").slice(0, 60);
  const width = kind === "backdrop" ? 1280 : kind === "profile" ? 300 : 500;
  const height = kind === "backdrop" ? 720 : kind === "profile" ? 300 : 750;
  const hue = hashHue(seed + kind);
  const words = seed
    .replace(/[-_]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.slice(0, 1).toUpperCase())
    .join("") || "PH";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<defs>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="hsl(${hue} 35% 18%)"/>
<stop offset="0.55" stop-color="hsl(${(hue + 28) % 360} 42% 10%)"/>
<stop offset="1" stop-color="#08090b"/>
</linearGradient>
<radialGradient id="r" cx="0.78" cy="0.18" r="0.8">
<stop offset="0" stop-color="hsl(${hue} 60% 45%)" stop-opacity="0.4"/>
<stop offset="1" stop-color="hsl(${hue} 60% 45%)" stop-opacity="0"/>
</radialGradient>
</defs>
<rect width="100%" height="100%" fill="url(#g)"/>
<rect width="100%" height="100%" fill="url(#r)"/>
<g opacity="0.3" stroke="#c9f24d" stroke-width="1">
<path d="M0 ${Math.round(height * 0.72)} L${width} ${Math.round(height * 0.56)}"/>
<path d="M0 ${Math.round(height * 0.8)} L${width} ${Math.round(height * 0.66)}"/>
</g>
<text x="50%" y="52%" text-anchor="middle" font-family="system-ui, sans-serif" font-size="${Math.round(width * 0.16)}" font-weight="700" fill="#f2f4f6" letter-spacing="-2">${words}</text>
</svg>`;
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
