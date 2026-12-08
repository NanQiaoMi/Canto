"use client";

import React, { useCallback, useMemo, useState } from "react";
import { ArrowUpDown, CheckSquare, Square } from "lucide-react";
import { Song } from "@/types/song";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { VirtualList, type VirtualListHandle } from "@/components/shared/Glass/VirtualList";
import {
  CompactSearchResultRow,
  formatSearchDuration,
  getSearchResultKey,
  getSearchSourceLabel,
  SEARCH_LIST_MAX_HEIGHT,
  SEARCH_RESULT_ROW_HEIGHT,
  SEARCH_ROW_CONTENT_HEIGHT,
  SearchAlternateSourcesDrawer,
  SearchProviderStatusBar,
  SearchQualityBadge,
  SearchRowActions,
  SearchSourceBadge,
  type SearchProviderStatusBarProps,
} from "./searchResultParts";

export {
  formatSearchDuration,
  getSearchResultKey,
  getSearchSourceLabel,
  SEARCH_LIST_MAX_HEIGHT,
  SEARCH_RESULT_ROW_HEIGHT,
  SEARCH_ROW_CONTENT_HEIGHT,
  SearchAlternateSourcesDrawer,
  SearchProviderStatusBar,
  SearchSourceBadge,
  type SearchProviderStatusBarProps,
};

export type SearchSortField = "index" | "title" | "artist" | "album" | "duration";

export interface SearchResultsSortConfig {
  field: SearchSortField;
  order: "asc" | "desc";
  onToggle: (field: SearchSortField) => void;
}

export interface SearchResultsListProps {
  songs: Song[];
  variant: "compact" | "table";
  virtualized?: boolean;
  listRef?: React.RefObject<VirtualListHandle | null>;
  onPlay: (song: Song) => void;
  onAddNext: (song: Song) => void;
  onAddToQueue: (song: Song) => void;
  onDownload?: (song: Song) => void;
  isSongOffline?: (songId: string) => boolean;
  onArtistClick?: (artist: string) => void;
  onContextMenu?: (e: React.MouseEvent, song: Song) => void;
  selectedIds?: ReadonlySet<string>;
  onToggleSelect?: (songId: string) => void;
  onToggleSelectAll?: () => void;
  sort?: SearchResultsSortConfig;
  showQualityBadge?: boolean;
}

export function SearchResultsList({
  songs,
  variant,
  virtualized = false,
  listRef,
  onPlay,
  onAddNext,
  onAddToQueue,
  onDownload,
  isSongOffline,
  onArtistClick,
  onContextMenu,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  sort,
  showQualityBadge = false,
}: SearchResultsListProps) {
  const [expandedAltSongKey, setExpandedAltSongKey] = useState<string | null>(null);

  const handleToggleAlternates = useCallback((song: Song) => {
    const key = `${song.source}:${song.id}`;
    setExpandedAltSongKey((prev) => (prev === key ? null : key));
  }, []);

  const expandedAltSong = useMemo(() => {
    if (!expandedAltSongKey) return null;
    return songs.find((s) => `${s.source}:${s.id}` === expandedAltSongKey) ?? null;
  }, [expandedAltSongKey, songs]);

  const renderCompactRow = useCallback(
    (song: Song, index: number) => {
      const key = `${song.source}:${song.id}`;
      return (
        <CompactSearchResultRow
          key={getSearchResultKey(song, index)}
          song={song}
          index={index}
          onPlay={onPlay}
          onAddNext={onAddNext}
          onAddToQueue={onAddToQueue}
          onDownload={onDownload}
          isDownloaded={isSongOffline ? isSongOffline(song.id) : false}
          onToggleAlternates={handleToggleAlternates}
          isAlternatesExpanded={expandedAltSongKey === key}
        />
      );
    },
    [
      onPlay,
      onAddNext,
      onAddToQueue,
      onDownload,
      isSongOffline,
      handleToggleAlternates,
      expandedAltSongKey,
    ]
  );

  const allSelected = Boolean(selectedIds && songs.length > 0 && selectedIds.size === songs.length);

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {expandedAltSong && expandedAltSong.alternateSources && (
        <SearchAlternateSourcesDrawer
          song={expandedAltSong}
          onPlay={onPlay}
          onClose={() => setExpandedAltSongKey(null)}
        />
      )}

      {variant === "compact" ? (
        virtualized ? (
          <div
            className="max-h-[44vh] shrink-0"
            style={{
              height: Math.min(SEARCH_LIST_MAX_HEIGHT, songs.length * SEARCH_RESULT_ROW_HEIGHT),
            }}
          >
            <VirtualList
              items={songs}
              itemHeight={SEARCH_RESULT_ROW_HEIGHT}
              handleRef={listRef}
              getItemKey={getSearchResultKey}
              className="custom-scrollbar h-full pr-1"
              renderItem={renderCompactRow}
            />
          </div>
        ) : (
          <div className="space-y-1">{songs.map(renderCompactRow)}</div>
        )
      ) : (
        <div className="custom-scrollbar flex flex-1 flex-col overflow-y-auto">
          <div className="sticky top-0 z-20 flex select-none items-center border-b border-line bg-surface-base px-4 py-3 text-caption font-medium text-fg-secondary">
            <div className="flex w-16 shrink-0 items-center justify-center gap-2">
              {onToggleSelectAll && (
                <button
                  type="button"
                  onClick={onToggleSelectAll}
                  className="cursor-pointer hover:text-fg"
                  title="全选"
                >
                  {allSelected ? (
                    <CheckSquare className="h-4 w-4 text-fg" />
                  ) : (
                    <Square className="h-4 w-4 text-fg-tertiary" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => sort?.onToggle("index")}
                className="cursor-pointer font-mono hover:text-fg"
              >
                #
              </button>
            </div>
            {(
              [
                ["title", "歌曲名", "min-w-[220px] flex-[4] px-3 justify-start"],
                ["artist", "歌手", "min-w-[140px] flex-[2.5] px-3 justify-start"],
                ["album", "专辑", "min-w-[150px] flex-[3] px-3 justify-start"],
                ["duration", "时长", "w-24 shrink-0 px-2 justify-end"],
              ] as const
            ).map(([field, label, cls]) => (
              <button
                key={field}
                type="button"
                onClick={() => sort?.onToggle(field)}
                className={`flex cursor-pointer items-center gap-1.5 hover:text-fg ${cls}`}
              >
                <span>{label}</span>
                {sort && <ArrowUpDown className="h-3.5 w-3.5 opacity-45" />}
              </button>
            ))}
            <div className="w-36 shrink-0 pr-4 text-right">操作</div>
          </div>

          <div className="divide-y divide-line p-2">
            {songs.map((song, idx) => {
              const isSelected = Boolean(selectedIds?.has(song.id));
              const isDownloaded = isSongOffline ? isSongOffline(song.id) : false;
              const altCount = song.alternateSources?.length ?? 0;
              const altKey = `${song.source}:${song.id}`;
              const isAltExpanded = expandedAltSongKey === altKey;

              return (
                <div
                  key={getSearchResultKey(song, idx)}
                  data-search-index={idx}
                  onClick={() => onPlay(song)}
                  onDoubleClick={() => onPlay(song)}
                  onContextMenu={(e) => onContextMenu?.(e, song)}
                  className={`group flex cursor-pointer select-none items-center rounded-card px-2 py-2.5 transition-colors ${
                    isSelected
                      ? "border border-emphasis/40 bg-white/[0.08]"
                      : "border border-transparent hover:bg-white/[0.04]"
                  }`}
                >
                  <div
                    className="flex w-16 shrink-0 items-center justify-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {onToggleSelect && (
                      <button
                        type="button"
                        onClick={() => onToggleSelect(song.id)}
                        className="cursor-pointer text-fg-tertiary hover:text-fg"
                      >
                        {isSelected ? (
                          <CheckSquare className="h-4 w-4 text-fg" />
                        ) : (
                          <Square className="h-4 w-4 text-fg-tertiary" />
                        )}
                      </button>
                    )}
                    <span className="w-4 text-center font-mono text-caption tabular-nums text-fg-tertiary">
                      {idx + 1}
                    </span>
                  </div>

                  <div className="flex min-w-[220px] flex-[4] items-center gap-2.5 overflow-hidden px-3">
                    <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-control bg-surface-content">
                      <CoverImage
                        src={song.cover}
                        alt={song.title}
                        fill
                        size="sm"
                        sizes="36px"
                        className="object-cover"
                      />
                    </div>
                    <span className="truncate text-body font-medium text-fg">{song.title}</span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {showQualityBadge && <SearchQualityBadge song={song} />}
                      <SearchSourceBadge source={song.source} />
                      {isDownloaded && (
                        <span className="rounded-control border border-line bg-surface-content px-1.5 py-0.5 text-caption text-fg-secondary">
                          已离线
                        </span>
                      )}
                      {altCount > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleAlternates(song);
                          }}
                          className={`rounded-control border px-2 py-0.5 text-caption transition-colors ${
                            isAltExpanded
                              ? "border-emphasis bg-emphasis text-emphasis-contrast"
                              : "border-line bg-surface-content text-fg-secondary hover:text-fg"
                          }`}
                        >
                          +{altCount} 备用源
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="min-w-[140px] flex-[2.5] overflow-hidden px-3">
                    {onArtistClick ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onArtistClick(song.artist);
                        }}
                        className="truncate text-left text-caption text-fg-secondary transition-colors hover:text-fg hover:underline"
                      >
                        {song.artist}
                      </button>
                    ) : (
                      <span className="truncate text-caption text-fg-secondary">{song.artist}</span>
                    )}
                  </div>

                  <div className="min-w-[150px] flex-[3] overflow-hidden truncate px-3 text-caption text-fg-tertiary">
                    {song.album || "—"}
                  </div>

                  <div className="w-24 shrink-0 px-2 text-right font-mono text-caption tabular-nums text-fg-tertiary">
                    {formatSearchDuration(song.duration)}
                  </div>

                  <div
                    className="flex w-36 shrink-0 items-center justify-end pr-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <SearchRowActions
                      song={song}
                      variant="table"
                      isDownloaded={isDownloaded}
                      onPlay={onPlay}
                      onAddNext={onAddNext}
                      onAddToQueue={onAddToQueue}
                      onDownload={onDownload}
                      onContextMenu={onContextMenu}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
