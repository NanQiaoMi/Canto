"use client";

import React, { memo } from "react";
import { Download, ListPlus, MoreHorizontal, Play, Plus, RotateCw } from "lucide-react";
import { Song } from "@/types/song";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { SEARCH_PROVIDER_LABELS, type SearchProviderStatus } from "@/lib/search/onlineSearch";

// Row = 12px padding + 36px cover = 48px; + 4px gap = 52px VirtualList item slot.
export const SEARCH_ROW_CONTENT_HEIGHT = 48;
export const SEARCH_RESULT_ROW_HEIGHT = 52;
export const SEARCH_LIST_MAX_HEIGHT = 420;

const SOURCE_LABEL_ALIASES: Record<string, string> = {
  ...SEARCH_PROVIDER_LABELS,
  wy: "网易云",
  tx: "QQ 音乐",
  kg: "酷狗",
  kw: "酷我",
  mg: "咪咕",
  migu: "咪咕",
  lx: "洛雪源",
  upload: "本地",
};

export function getSearchResultKey(song: Song, index: number): string {
  return `${song.source || "src"}-${song.id || "id"}-${index}`;
}

export function getSearchSourceLabel(source?: string): string {
  if (!source) return "在线";
  const normalized = source.toLowerCase();
  return SOURCE_LABEL_ALIASES[normalized] || SEARCH_PROVIDER_LABELS[source] || source;
}

export function formatSearchDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "--:--";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function SearchSourceBadge({ source }: { source?: string }) {
  if (!source) return null;
  return (
    <span className="shrink-0 rounded-control border border-line bg-surface-content px-1.5 py-0.5 text-caption text-fg-secondary">
      {getSearchSourceLabel(source)}
    </span>
  );
}

export function SearchQualityBadge({ song }: { song: Song }) {
  const isHiRes = song.title.includes("24bit") || song.format === "flac";
  return (
    <span className="shrink-0 rounded-control border border-line bg-surface-content px-1.5 py-0.5 text-caption text-fg-secondary">
      {isHiRes ? "高解析" : "无损"}
    </span>
  );
}

export interface SearchProviderStatusBarProps {
  providerStatuses: SearchProviderStatus[];
  errorMessage?: string | null;
  isSearching?: boolean;
  onRetry?: () => void;
  onOpenSourceConfig?: () => void;
}

export function SearchProviderStatusBar({
  providerStatuses,
  errorMessage,
  isSearching = false,
  onRetry,
  onOpenSourceConfig,
}: SearchProviderStatusBarProps) {
  if (providerStatuses.length === 0 && !errorMessage) return null;

  const attempted = providerStatuses.filter((p) => p.state !== "unconfigured");
  const unconfiguredCount = providerStatuses.filter((p) => p.state === "unconfigured").length;
  const hasFailure =
    Boolean(errorMessage) || attempted.some((p) => p.state === "failed" || p.state === "timeout");

  return (
    <div
      data-testid="search-provider-status"
      className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface-content px-2.5 py-1.5 text-caption text-fg-secondary"
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        {attempted.map((p) => (
          <span
            key={p.source}
            className={
              p.state === "failed"
                ? "text-danger"
                : p.state === "timeout"
                  ? "text-warning"
                  : "text-fg"
            }
          >
            {p.label} {p.state === "ok" ? `${p.count} 条` : p.state === "timeout" ? "超时" : "失败"}
          </span>
        ))}
        {attempted.length === 0 && errorMessage && (
          <span className="text-danger">{errorMessage}</span>
        )}
        {attempted.length === 0 && !errorMessage && unconfiguredCount > 0 && !isSearching && (
          <span className="text-fg-tertiary">在线音源未配置</span>
        )}
        {attempted.length > 0 && unconfiguredCount > 0 && (
          <span className="text-fg-tertiary">未配置 {unconfiguredCount} 个</span>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {attempted.length === 0 && unconfiguredCount > 0 && onOpenSourceConfig && (
          <button
            type="button"
            onClick={onOpenSourceConfig}
            className="rounded-control border border-line px-2 py-0.5 text-caption text-fg hover:bg-white/[0.06]"
          >
            配置音源
          </button>
        )}
        {hasFailure && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 rounded-control border border-line px-2 py-0.5 text-caption text-fg hover:bg-white/[0.06]"
          >
            <RotateCw className="h-3 w-3" />
            <span>重试</span>
          </button>
        )}
      </div>
    </div>
  );
}

export function SearchAlternateSourcesDrawer({
  song,
  onPlay,
  onClose,
}: {
  song: Song;
  onPlay: (song: Song) => void;
  onClose: () => void;
}) {
  if (!song.alternateSources?.length) return null;
  return (
    <div
      data-testid="search-alternate-sources"
      className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface-content px-2.5 py-2 text-caption"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-fg-secondary">《{song.title}》备用音源：</span>
        {song.alternateSources.map((alt, idx) => (
          <button
            key={`${alt.source}-${alt.id}-${idx}`}
            type="button"
            onClick={() => onPlay(alt)}
            className="rounded-control border border-line px-2 py-0.5 text-caption text-fg hover:bg-white/[0.06]"
          >
            {getSearchSourceLabel(alt.source)}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={onClose}
        className="text-caption text-fg-tertiary hover:text-fg"
      >
        收起
      </button>
    </div>
  );
}

export function SearchRowActions({
  song,
  variant,
  isDownloaded,
  onPlay,
  onAddNext,
  onAddToQueue,
  onDownload,
  onContextMenu,
}: {
  song: Song;
  variant: "compact" | "table";
  isDownloaded: boolean;
  onPlay: (song: Song) => void;
  onAddNext: (song: Song) => void;
  onAddToQueue: (song: Song) => void;
  onDownload?: (song: Song) => void;
  onContextMenu?: (e: React.MouseEvent, song: Song) => void;
}) {
  const stop = (e: React.MouseEvent, fn: () => void) => {
    e.stopPropagation();
    fn();
  };
  const btnCls =
    variant === "compact"
      ? "flex h-6 w-6 items-center justify-center rounded-control bg-white/10 text-fg-secondary transition-colors hover:bg-white/20 hover:text-fg"
      : "flex h-7 w-7 items-center justify-center rounded-control bg-white/10 text-fg-secondary transition-colors hover:bg-white/20 hover:text-fg";

  return (
    <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
      {variant === "table" && (
        <button
          type="button"
          onClick={(e) => stop(e, () => onPlay(song))}
          className={btnCls}
          title="立即播放"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
        </button>
      )}
      <button
        type="button"
        onClick={(e) => stop(e, () => onAddNext(song))}
        className={btnCls}
        title="下一首播放"
      >
        <ListPlus className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={(e) => stop(e, () => onAddToQueue(song))}
        className={btnCls}
        title="添加到队列"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
      {onDownload && (
        <button
          type="button"
          disabled={isDownloaded}
          onClick={(e) => stop(e, () => onDownload(song))}
          className={`${btnCls} disabled:opacity-40`}
          title={isDownloaded ? "已离线" : "离线下载"}
        >
          <Download className="h-3.5 w-3.5" />
        </button>
      )}
      {variant === "table" && onContextMenu && (
        <button
          type="button"
          onClick={(e) => stop(e, () => onContextMenu(e, song))}
          className={btnCls}
          title="更多操作"
        >
          <MoreHorizontal className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

interface CompactRowProps {
  song: Song;
  index: number;
  onPlay: (song: Song) => void;
  onAddNext: (song: Song) => void;
  onAddToQueue: (song: Song) => void;
  onDownload?: (song: Song) => void;
  isDownloaded: boolean;
  onToggleAlternates: (song: Song) => void;
  isAlternatesExpanded: boolean;
}

export const CompactSearchResultRow = memo(function CompactSearchResultRow({
  song,
  index,
  onPlay,
  onAddNext,
  onAddToQueue,
  onDownload,
  isDownloaded,
  onToggleAlternates,
  isAlternatesExpanded,
}: CompactRowProps) {
  const altCount = song.alternateSources?.length ?? 0;
  return (
    <div
      data-search-index={index}
      onClick={() => onPlay(song)}
      style={{ height: SEARCH_ROW_CONTENT_HEIGHT }}
      className="group flex cursor-pointer items-center gap-2.5 rounded-card p-1.5 transition-colors hover:bg-white/10"
    >
      <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-control bg-surface-content">
        <CoverImage
          src={song.cover}
          alt={song.title}
          fill
          size="sm"
          sizes="36px"
          className="object-cover"
        />
        <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
          <Play className="h-4 w-4 fill-white text-white" />
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-body font-medium text-fg">{song.title}</span>
          <SearchSourceBadge source={song.source} />
        </div>
        <div className="mt-0.5 truncate text-caption text-fg-tertiary">
          {song.artist} {song.album ? `• ${song.album}` : ""}
        </div>
      </div>

      <div className="mr-1 shrink-0 font-mono text-caption tabular-nums text-fg-tertiary">
        {formatSearchDuration(song.duration)}
      </div>

      {altCount > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleAlternates(song);
          }}
          className={`shrink-0 rounded-control border px-2 py-0.5 text-caption transition-colors ${
            isAlternatesExpanded
              ? "border-emphasis bg-emphasis text-emphasis-contrast"
              : "border-line bg-surface-content text-fg-secondary hover:text-fg"
          }`}
          title="查看同曲目在线备用音源"
        >
          +{altCount} 备用源
        </button>
      )}

      <SearchRowActions
        song={song}
        variant="compact"
        isDownloaded={isDownloaded}
        onPlay={onPlay}
        onAddNext={onAddNext}
        onAddToQueue={onAddToQueue}
        onDownload={onDownload}
      />
    </div>
  );
});
CompactSearchResultRow.displayName = "CompactSearchResultRow";
