"use client";

import { useQuery } from "@tanstack/react-query";
import type { FileStatus, SourceItem, Title } from "@/lib/types";
import { apiUrl, sourceStatus } from "@/lib/utils";
import { useLang } from "@/lib/client";
import { translate } from "@/lib/i18n";
import { Modal } from "./Modal";
import { Icon } from "./Icon";

export function SourcePanel({
  title,
  season,
  episode,
  selected,
  onSelect,
  onPlay,
  onClose,
  playLabel,
  closing = false,
}: {
  title: Title;
  season?: number;
  episode?: number;
  selected: string;
  onSelect: (sourceKey: string) => void;
  onPlay: (sourceKey: string, url: string) => void;
  onClose: () => void;
  playLabel: string;
  closing?: boolean;
}) {
  const [lang] = useLang();
  const t = (key: string) => translate(lang, key);

  const filesQuery = useQuery<FileStatus>({
    queryKey: ["files", title.tmdbId],
    queryFn: async () => {
      const response = await fetch(`${apiUrl(`/api/files/${title.tmdbId}`)}`);
      if (!response.ok) return { local: false, quality: null, langs: [], subs: [], downloading: false };
      return (await response.json()) as FileStatus;
    },
  });

  const sourcesQuery = useQuery<SourceItem[]>({
    queryKey: ["sources", title.tmdbId, title.type, season, episode],
    queryFn: async () => {
      const params = new URLSearchParams({
        tmdb: String(title.tmdbId),
        type: title.type,
      });
      if (season) params.set("season", String(season));
      if (episode) params.set("episode", String(episode));
      const response = await fetch(`${apiUrl("/api/sources")}?${params.toString()}`);
      if (!response.ok) return [];
      const data: unknown = await response.json();
      return Array.isArray(data) ? (data as SourceItem[]) : [];
    },
  });

  const files = filesQuery.data;
  const localKey = "local";
  const sources = (sourcesQuery.data || []).filter((source) => source.url);
  const localSelected = selected === localKey && files?.local;
  const activeKey = localSelected
    ? localKey
    : sources.some((source) => source.source === selected)
      ? selected
      : sources[0]?.source || (files?.local ? localKey : "");
  const activeSource = sources.find((source) => source.source === activeKey);

  return (
    <Modal title={t("sources")} subtitle={title.title} onClose={onClose} closing={closing}>
      <p className="modal-sub">{t("sourcesSub")}</p>
      {sourcesQuery.isLoading || filesQuery.isLoading ? (
        <div className="source-list">
          {[0, 1, 2].map((index) => (
            <div className="skeleton skeleton-line" style={{ height: 62 }} key={index} />
          ))}
        </div>
      ) : !files?.local && sources.length === 0 ? (
        <div className="empty-state">
          <strong>{t("noSources")}</strong>
          {t("noSourcesHint")}
          <div style={{ marginTop: 14, display: "flex", gap: 8, justifyContent: "center" }}>
            <button
              type="button"
              className="btn btn-small"
              onClick={() => {
                void sourcesQuery.refetch();
                void filesQuery.refetch();
              }}
            >
              {t("retry")}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="source-list">
            {files?.local ? (
              <button
                type="button"
                className="source-item"
                style={{
                  textAlign: "left",
                  borderColor: localSelected
                    ? "color-mix(in srgb, var(--color-accent) 55%, var(--color-border))"
                    : undefined,
                }}
                onClick={() => onSelect(localKey)}
                aria-pressed={localSelected}
              >
                <span className="source-dot green" />
                <span className="source-main">
                  <span className="source-name">{t("localCopy")}</span>
                  <span className="source-meta" style={{ display: "block" }}>
                    {files.quality || "HD"} · {files.langs.join(", ") || "Audio original"}
                  </span>
                </span>
                <Icon name={localSelected ? "check" : "play"} size={16} />
              </button>
            ) : null}
            {sources.map((source) => {
              const status = sourceStatus(source.score);
              const isSelected = activeKey === source.source;
              const isEmbed = /embed/i.test(source.kind || "");
              return (
                <div
                  key={source.source}
                  className="source-item"
                  style={{
                    borderColor: isSelected
                      ? "color-mix(in srgb, var(--color-accent) 55%, var(--color-border))"
                      : undefined,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(source.source)}
                    aria-pressed={isSelected}
                    style={{
                      flex: 1,
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      background: "none",
                      border: 0,
                      textAlign: "left",
                      padding: 0,
                    }}
                  >
                    <span className={`source-dot ${status}`} />
                    <span className="source-main">
                      <span className="source-name">
                        {source.source}
                        {source.language ? <span style={{ marginLeft: 8, opacity: 0.72, fontSize: 12 }}>· {source.language}</span> : null}
                      </span>
                      <span className="source-meta" style={{ display: "block" }}>
                        {t("quality")}: {isEmbed ? "Iframe" : source.kind || "HLS"} · {t("status")}:{" "}
                        {status === "green" ? "OK" : status === "amber" ? "Lenta" : "Dudosa"}
                      </span>
                    </span>
                  </button>
                  {!isEmbed ? (
                    <a
                      className="header-icon"
                      href={source.url}
                      download
                      aria-label={`${t("downloadBrowser")} · ${source.source}`}
                      title={t("downloadBrowser")}
                    >
                      <Icon name="download" size={15} />
                    </a>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!activeKey}
              onClick={() => {
                if (!activeKey) return;
                const url =
                  activeKey === localKey
                    ? `${apiUrl(`/api/files/${title.tmdbId}`)}`
                    : activeSource?.url || "";
                onPlay(activeKey, url);
              }}
            >
              <Icon name="play" size={16} />
              {playLabel}
            </button>
            <button type="button" className="btn" onClick={onClose}>
              {t("cancel")}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
