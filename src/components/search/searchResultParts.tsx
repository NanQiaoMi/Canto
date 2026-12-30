"use client";

import React, { memo } from "react";
import { albumBeside } from "@/lib/library/albumName";
import { Song } from "@/types/song";
import { SongRow, Word, formatArtist, sheetStyles } from "@/components/paper/SideSheet";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { songMenuProps } from "@/lib/songMenu/songMenu";
import { SEARCH_PROVIDER_LABELS, type SearchProviderStatus } from "@/lib/search/onlineSearch";

/** 和 SideSheet 里歌曲行的高度一致 */
export const SEARCH_RESULT_ROW_HEIGHT = 70;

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
  demo: "示例",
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
      className="flex flex-wrap items-baseline gap-x-6 gap-y-2 pb-4 text-[15px] text-soft"
    >
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        {attempted.map((p) => (
          <span
            key={p.source}
            className={
              p.state === "failed"
                ? "text-danger"
                : p.state === "timeout"
                  ? "text-warning"
                  : undefined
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
      <div className="flex shrink-0 items-baseline gap-5 text-ink">
        {attempted.length === 0 && unconfiguredCount > 0 && onOpenSourceConfig && (
          <Word onClick={onOpenSourceConfig}>配置音源</Word>
        )}
        {hasFailure && onRetry && <Word onClick={onRetry}>重试</Word>}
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
            className="rounded-control border border-line px-2 py-0.5 text-caption text-fg hover:bg-fg/[0.06]"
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

function CompactActions({
  song,
  onAddNext,
  onAddToQueue,
  onDownload,
  isDownloaded,
  onToggleAlternates,
  isAlternatesExpanded,
}: Omit<CompactRowProps, "index" | "onPlay">) {
  const altCount = song.alternateSources?.length ?? 0;
  return (
    <>
      {altCount > 0 && (
        <Word
          aria-expanded={isAlternatesExpanded}
          title="这首歌在别的音源也有"
          onClick={() => onToggleAlternates(song)}
        >
          +{altCount} 备用源
        </Word>
      )}
      <Word onClick={() => onAddNext(song)}>下一首放</Word>
      <Word title="加到接着放的最后" onClick={() => onAddToQueue(song)}>
        加到最后
      </Word>
      {onDownload && (
        <Word disabled={isDownloaded} onClick={() => onDownload(song)}>
          {isDownloaded ? "已离线" : "离线下载"}
        </Word>
      )}
    </>
  );
}

const describeSong = (song: Song) =>
  `${formatArtist(song.artist)}${albumBeside(song) && `，《${albumBeside(song)}》`}，${getSearchSourceLabel(song.source)}`;

/** 搜索面板里的一行 */
export const CompactSearchResultRow = memo(function CompactSearchResultRow({
  index,
  onPlay,
  ...actions
}: CompactRowProps) {
  const { song } = actions;
  return (
    <SongRow
      song={song}
      data-search-index={index}
      onClick={() => onPlay(song)}
      title={song.title}
      note={describeSong(song)}
      cover={song.cover}
      meta={formatSearchDuration(song.duration)}
      tools={<CompactActions {...actions} />}
    />
  );
});
CompactSearchResultRow.displayName = "CompactSearchResultRow";

/** 最像的一首放大，放进色块 */
export function BestSearchResult({ index, onPlay, ...actions }: CompactRowProps) {
  const { song } = actions;
  return (
    <div
      data-search-index={index}
      data-list-row
      {...songMenuProps(song)}
      onClick={() => onPlay(song)}
      className={`${sheetStyles.now} cursor-pointer`}
    >
      <div className="relative h-[76px] w-[76px] shrink-0 md:h-28 md:w-28">
        <CoverImage src={song.cover} alt={song.title} sizes="112px" className="object-cover" />
      </div>
      <div className="min-w-0 flex-1">
        <button type="button" data-row-main className={sheetStyles.big}>
          {song.title}
        </button>
        <div className="mt-1 truncate">
          {describeSong(song)}，{formatSearchDuration(song.duration)}
        </div>
        <div className={`${sheetStyles.acts} mt-3`} onClick={(event) => event.stopPropagation()}>
          <CompactActions {...actions} />
        </div>
      </div>
      <button type="button" tabIndex={-1} className={`${sheetStyles.solid} max-md:hidden`}>
        播放
      </button>
    </div>
  );
}
