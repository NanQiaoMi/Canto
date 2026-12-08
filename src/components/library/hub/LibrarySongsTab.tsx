"use client";

import React, { useCallback, useMemo, useState } from "react";
import { ListPlus, Music2, Pencil, Play, Search, Trash2, Upload } from "lucide-react";
import { Song } from "@/types/song";
import { usePlaylistStore } from "@/store/playlistStore";
import {
  selectRemoveSong,
  selectSongs,
  selectUpdateSong,
} from "@/store/selectors/playlistSelectors";
import { useAudioStore } from "@/store/audioStore";
import { useQueueStore } from "@/store/queueStore";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { formatSearchDuration, SearchSourceBadge } from "@/components/search/SearchResultsList";
import { isLocalSong } from "@/lib/search/onlineSearch";
import type { SongsSubView } from "@/lib/library/hubTabs";
import { SongEditForm } from "@/components/library/SongEditForm";
import { LxMusicSearchTab } from "./LxMusicSearchTab";

interface LibrarySongsTabProps {
  subView: SongsSubView;
  onChangeSubView: (view: SongsSubView) => void;
  onGoToImport: () => void;
}

type SourceFilter = "all" | "local" | "online";

export const LibrarySongsTab: React.FC<LibrarySongsTabProps> = ({
  subView,
  onChangeSubView,
  onGoToImport,
}) => {
  const songs = usePlaylistStore(selectSongs);
  const updateSong = usePlaylistStore(selectUpdateSong);
  const removeSong = usePlaylistStore(selectRemoveSong);
  const playQueue = useAudioStore((state) => state.playQueue);
  const insertNext = useQueueStore((state) => state.insertNext);

  const [filterText, setFilterText] = useState("");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [editingSong, setEditingSong] = useState<Song | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filteredSongs = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return songs.filter((song) => {
      if (sourceFilter === "local" && !isLocalSong(song)) return false;
      if (sourceFilter === "online" && isLocalSong(song)) return false;
      if (!q) return true;
      return (
        song.title.toLowerCase().includes(q) ||
        song.artist.toLowerCase().includes(q) ||
        (song.album || "").toLowerCase().includes(q)
      );
    });
  }, [songs, filterText, sourceFilter]);

  const handlePlay = useCallback(
    (index: number) => {
      if (filteredSongs.length === 0) return;
      playQueue(filteredSongs, index);
    },
    [filteredSongs, playQueue]
  );

  const handleQueueNext = useCallback(
    (song: Song) => {
      insertNext(song);
      setFeedback(`已将《${song.title}》设为下一首播放`);
    },
    [insertNext]
  );

  const handleRemove = useCallback(
    (song: Song) => {
      removeSong(song.id);
      setFeedback(`已从曲库移除《${song.title}》`);
    },
    [removeSong]
  );

  const handleSaveEdit = useCallback(
    (updated: Song) => {
      updateSong(updated.id, updated);
      setEditingSong(null);
      setFeedback(`已更新《${updated.title}》信息`);
    },
    [updateSong]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-card border border-line bg-surface-content p-1">
          <button
            type="button"
            onClick={() => onChangeSubView("library")}
            className={`rounded-control px-3 py-1.5 text-caption font-medium transition-colors ${
              subView === "library"
                ? "bg-emphasis text-emphasis-contrast"
                : "text-fg-secondary hover:text-fg"
            }`}
          >
            曲库歌曲 ({songs.length})
          </button>
          <button
            type="button"
            onClick={() => onChangeSubView("online")}
            className={`rounded-control px-3 py-1.5 text-caption font-medium transition-colors ${
              subView === "online"
                ? "bg-emphasis text-emphasis-contrast"
                : "text-fg-secondary hover:text-fg"
            }`}
          >
            全网搜歌
          </button>
        </div>

        {subView === "library" && (
          <button
            type="button"
            onClick={onGoToImport}
            className="inline-flex items-center gap-1.5 rounded-control border border-line bg-surface-content px-3 py-1.5 text-caption text-fg transition-colors hover:bg-white/[0.06]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>导入本地音乐</span>
          </button>
        )}
      </div>

      {subView === "online" ? (
        <LxMusicSearchTab />
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface-content p-3">
            <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-control border border-line bg-surface-base px-3 py-1.5">
              <Search className="h-4 w-4 shrink-0 text-fg-tertiary" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="筛选曲库歌曲、歌手、专辑..."
                className="w-full min-w-0 bg-transparent text-body text-fg placeholder:text-fg-tertiary focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1">
              {(
                [
                  ["all", "全部"],
                  ["local", "本地"],
                  ["online", "在线"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setSourceFilter(value)}
                  className={`rounded-control px-2.5 py-1 text-caption transition-colors ${
                    sourceFilter === value
                      ? "bg-emphasis text-emphasis-contrast font-medium"
                      : "text-fg-secondary hover:bg-white/[0.06] hover:text-fg"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {feedback && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-control border border-line bg-surface-content px-3 py-2 text-caption text-fg-secondary"
            >
              {feedback}
            </div>
          )}

          {filteredSongs.length === 0 ? (
            <div
              data-state="empty"
              className="flex min-h-60 flex-col items-center justify-center gap-3 rounded-card border border-line bg-surface-content p-6 text-center"
            >
              <Music2 className="h-10 w-10 text-fg-tertiary" />
              <p className="text-body text-fg-secondary">当前没有符合条件的曲库歌曲</p>
              <button
                type="button"
                onClick={onGoToImport}
                className="rounded-control bg-emphasis px-4 py-1.5 text-caption font-medium text-emphasis-contrast"
              >
                导入本地音乐
              </button>
            </div>
          ) : (
            <div className="divide-y divide-line rounded-card border border-line bg-surface-content">
              {filteredSongs.map((song, idx) => (
                <div
                  key={song.id}
                  data-library-song-id={song.id}
                  className="flex items-center justify-between gap-3 px-3 py-2.5 transition-colors hover:bg-white/[0.04]"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-control bg-surface-base">
                      <CoverImage
                        src={song.cover}
                        alt={song.title}
                        fill
                        size="sm"
                        sizes="36px"
                        className="object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-body font-medium text-fg">{song.title}</span>
                        <SearchSourceBadge source={song.source} />
                      </div>
                      <p className="truncate text-caption text-fg-tertiary">
                        {song.artist} {song.album ? `· ${song.album}` : "· —"}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="mr-2 font-mono text-caption tabular-nums text-fg-tertiary">
                      {formatSearchDuration(song.duration)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handlePlay(idx)}
                      className="rounded-control border border-line px-2 py-1 text-caption text-fg hover:bg-white/[0.06]"
                      title="播放"
                    >
                      <Play className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQueueNext(song)}
                      className="rounded-control border border-line px-2 py-1 text-caption text-fg-secondary hover:bg-white/[0.06] hover:text-fg"
                      title="下一首"
                    >
                      <ListPlus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingSong(song)}
                      className="rounded-control border border-line px-2 py-1 text-caption text-fg-secondary hover:bg-white/[0.06] hover:text-fg"
                      title="编辑"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(song)}
                      className="rounded-control border border-line px-2 py-1 text-caption text-danger hover:bg-white/[0.06]"
                      title="删除"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {editingSong && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="编辑歌曲信息"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
        >
          <div className="w-full max-w-xl">
            <SongEditForm
              song={editingSong}
              onSave={handleSaveEdit}
              onCancel={() => setEditingSong(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
