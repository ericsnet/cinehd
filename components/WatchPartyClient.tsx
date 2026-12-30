"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Title } from "@/lib/types";
import { apiUrl } from "@/lib/utils";
import { useLang } from "@/lib/client";
import { translate } from "@/lib/i18n";
import { Icon } from "./Icon";

function randomCode(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function WatchPartyClient({
  type,
  slug,
  allowPopups = true,
}: {
  type: "movie" | "tv";
  slug: string;
  allowPopups?: boolean;
}) {
  const params = useSearchParams();
  const [lang] = useLang();
  const t = (key: string) => translate(lang, key);
  const [code, setCode] = useState(() => params.get("party") || "");
  const [copied, setCopied] = useState(false);
  const season = Number(params.get("s") || 1) || 1;
  const episode = Number(params.get("e") || 1) || 1;

  useEffect(() => {
    if (code) return;
    const next = randomCode();
    setCode(next);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("party", next);
      window.history.replaceState(null, "", `${url.pathname}${url.search}`);
    } catch {}
  }, [code]);

  const titleQuery = useQuery<Title>({
    queryKey: ["title", slug],
    queryFn: async () => {
      const response = await fetch(apiUrl(`/api/titles/${encodeURIComponent(slug)}`));
      if (!response.ok) throw new Error("notfound");
      return (await response.json()) as Title;
    },
  });

  const title = titleQuery.data;
  const embedUrl = useMemo(() => {
    if (!title || !code) return "";
    const id = title.imdbId || String(title.tmdbId);
    const base = "https://vidarium.st/embed";
    const path =
      type === "tv"
        ? `${base}/tv/${encodeURIComponent(id)}/${season}/${episode}`
        : `${base}/movie/${encodeURIComponent(id)}`;
    const url = new URL(path);
    url.searchParams.set("party", code);
    url.searchParams.set("color", "c9f24d");
    url.searchParams.set("autoplay", "1");
    return url.toString();
  }, [title, code, type, season, episode]);

  const detailHref = type === "tv" ? `/serie/${slug}` : `/pelicula/${slug}`;

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  return (
    <div className="player-shell">
      <div className="player-stage">
        {titleQuery.isLoading || !embedUrl ? (
          <p className="mono">{t("loading")}</p>
        ) : (
          <iframe
            className="player-iframe"
            src={embedUrl}
            title={`Sala de ${title?.title || slug}`}
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
            allowFullScreen
            sandbox={`allow-scripts allow-same-origin allow-forms allow-presentation${allowPopups ? " allow-popups allow-popups-to-escape-sandbox" : ""}`}
            referrerPolicy="origin"
          />
        )}
        <div className="player-top">
          <Link href={detailHref} aria-label={t("viewDetail")}>
            <Icon name="arrowLeft" size={17} />
            <span>{t("viewDetail")}</span>
          </Link>
          <span className="player-title">
            {title?.title || slug} · {t("watchParty")}
          </span>
          <span className="player-spacer" />
          <span className="party-code">Sala: {code || "…"}</span>
          <button type="button" className="party-copy" onClick={copyInvite}>
            <Icon key={copied ? "check" : "share"} name={copied ? "check" : "share"} size={15} className="pd-icon-swap" />
            <span>{copied ? t("copied") : "Copiar invitación"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
