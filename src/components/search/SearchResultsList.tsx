"use client";

import React, { useCallback, useMemo, useState } from "react";
import { Song } from "@/types/song";
import { VirtualList, type VirtualListHandle } from "@/components/shared/Glass/VirtualList";
import {
  BestSearchResult,
  CompactSearchResultRow,
  formatSearchDuration,
  getSearchResultKey,
  getSearchSourceLabel,
  SEARCH_RESULT_ROW_HEIGHT,
  SearchAlternateSourcesDrawer,
  SearchProviderStatusBar,
  type SearchProviderStatusBarProps,
} from "./searchResultParts";

export {
  formatSearchDuration,
  getSearchResultKey,
  getSearchSourceLabel,
  SEARCH_RESULT_ROW_HEIGHT,
  SearchAlternateSourcesDrawer,
  SearchProviderStatusBar,
  type SearchProviderStatusBarProps,
};

export interface SearchResultsListProps {
  songs: Song[];
  virtualized?: boolean;
  listRef?: React.RefObject<VirtualListHandle | null>;
  onPlay: (song: Song) => void;
  onAddNext: (song: Song) => void;
  onAddToQueue: (song: Song) => void;
  onDownload?: (song: Song) => void;
  isSongOffline?: (songId: string) => boolean;
}

export function SearchResultsList({
  songs,
  virtualized = false,
  listRef,
  onPlay,
  onAddNext,
  onAddToQueue,
  onDownload,
  isSongOffline,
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

  const rowProps = (song: Song, index: number) => ({
    song,
    index,
    onPlay,
    onAddNext,
    onAddToQueue,
    onDownload,
    isDownloaded: isSongOffline ? isSongOffline(song.id) : false,
    onToggleAlternates: handleToggleAlternates,
    isAlternatesExpanded: expandedAltSongKey === `${song.source}:${song.id}`,
  });

  const alternates = expandedAltSong?.alternateSources && (
    <SearchAlternateSourcesDrawer
      song={expandedAltSong}
      onPlay={onPlay}
      onClose={() => setExpandedAltSongKey(null)}
    />
  );

  const [best, ...others] = songs;
  if (!best) return null;
  return (
    <>
      <BestSearchResult {...rowProps(best, 0)} />
      {alternates}
      {others.length > 0 &&
        (virtualized ? (
          <VirtualList
            items={others}
            itemHeight={SEARCH_RESULT_ROW_HEIGHT}
            handleRef={listRef}
            getItemKey={(song, index) => getSearchResultKey(song, index + 1)}
            className="custom-scrollbar -mr-3 min-h-[210px] flex-1 pr-3"
            renderItem={(song, index) => <CompactSearchResultRow {...rowProps(song, index + 1)} />}
          />
        ) : (
          others.map((song, index) => (
            <CompactSearchResultRow
              key={getSearchResultKey(song, index + 1)}
              {...rowProps(song, index + 1)}
            />
          ))
        ))}
    </>
  );
}
