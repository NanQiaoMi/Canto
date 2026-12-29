"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Song } from "@/types/song";
import { usePlaylistStore } from "@/store/playlistStore";
import {
  selectRemoveSong,
  selectSongs,
  selectUpdateSong,
} from "@/store/selectors/playlistSelectors";
import { useAudioStore } from "@/store/audioStore";
import { useQueueStore } from "@/store/queueStore";
import { EngravedDisc } from "@/components/paper/EngravedDisc";
import { isLocalSong } from "@/lib/search/onlineSearch";
import type { SongsSubView } from "@/lib/library/hubTabs";
import { SongEditForm } from "@/components/library/SongEditForm";
import { usePlayerStore } from "@/store/playerStore";
import { useGradualCount } from "@/hooks/useGradualCount";
import { LibrarySongRow } from "./LibrarySongRow";
import { LxMusicSearchTab } from "./LxMusicSearchTab";
import { RecordWall } from "./RecordWall";
import { TextTabs } from "./TextTabs";
import { DragGhost, PlaylistTray } from "../playlists/PlaylistTray";
import { useSongDrag } from "@/hooks/useSongDrag";
import { Word } from "@/components/paper/SideSheet";
import { EmptyNote } from "@/components/paper/EmptyArt";
import styles from "../LibraryHub.module.css";

interface LibrarySongsTabProps {
  subView: SongsSubView;
  onChangeSubView: (view: SongsSubView) => void;
  onGoToImport: () => void;
}

type SourceFilter = "all" | "local" | "online";
type SongsLayout = "list" | "wall";

export const LibrarySongsTab: React.FC<LibrarySongsTabProps> = ({
  subView,
  onChangeSubView,
  onGoToImport,
}) => {
  const songs = usePlaylistStore(selectSongs);
  const updateSong = usePlaylistStore(selectUpdateSong);
  const removeSong = usePlaylistStore(selectRemoveSong);
  const playQueue = useAudioStore((state) => state.playQueue);
  const currentSong = usePlayerStore((state) => state.currentSong);
  const currentSongId = currentSong?.id;
  const insertNext = useQueueStore((state) => state.insertNext);

  const [filterText, setFilterText] = useState("");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [layout, setLayout] = useState<SongsLayout>("list");
  const [editingSong, setEditingSong] = useState<Song | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!editingSong) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setEditingSong(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [editingSong]);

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

  const rowCount = useGradualCount(filteredSongs.length);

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

  /** null 是没在挑歌 */
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  const [isChoosing, setChoosing] = useState(false);
  const togglePicked = useCallback(
    (song: Song) =>
      setPicked((current) => {
        const next = new Set(current);
        if (!next.delete(song.id)) next.add(song.id);
        return next;
      }),
    []
  );
  const pickedSongs = useMemo(
    () => (picked ? songs.filter(({ id }) => picked.has(id)) : []),
    [songs, picked]
  );
  const stopPicking = () => {
    setPicked(null);
    setChoosing(false);
  };
  // 拿起选中的一首，就是把选中的都拿起来
  const drag = useSongDrag((id) => {
    if (picked?.has(id)) return pickedSongs;
    const song = songs.find((item) => item.id === id);
    return song ? [song] : [];
  });

  const handleSaveEdit = useCallback(
    (updated: Song) => {
      updateSong(updated.id, updated);
      setEditingSong(null);
      setFeedback(`已更新《${updated.title}》信息`);
    },
    [updateSong]
  );

  // 正在播的那张从右边切进来；窄屏由样式收起
  const showRecord = currentSong !== null && layout === "list" && filteredSongs.length > 0;

  return (
    <div className="space-y-5">
      <TextTabs
        label="歌曲来源"
        value={subView}
        options={[
          ["library", "曲库歌曲"],
          ["online", "全网搜歌"],
        ]}
        onChange={onChangeSubView}
      />

      {subView === "online" ? (
        <LxMusicSearchTab />
      ) : (
        <div className={`space-y-4 ${showRecord ? styles.besideRecord : ""}`}>
          {showRecord && (
            <div className={styles.record}>
              <EngravedDisc song={currentSong} stage />
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
            <label className="flex min-w-[200px] max-w-md flex-1 items-center gap-2 border-b-2 border-ink py-1.5 focus-within:border-spot">
              <Search className="h-4 w-4 shrink-0" />
              <input
                type="text"
                aria-label="筛选曲库"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="筛选歌名、歌手、专辑"
                className="w-full min-w-0 bg-transparent text-subhead text-ink placeholder:text-soft focus:outline-none"
              />
            </label>
            <TextTabs
              label="筛选范围"
              value={sourceFilter}
              options={[
                ["all", "全部"],
                ["local", "本地"],
                ["online", "在线"],
              ]}
              onChange={setSourceFilter}
            />
            <TextTabs
              label="显示方式"
              value={layout}
              options={[
                ["list", "列表"],
                ["wall", "唱片墙"],
              ]}
              onChange={setLayout}
            />
            {layout === "list" && filteredSongs.length > 0 && (
              <Word
                aria-pressed={picked !== null}
                onClick={() => (picked ? stopPicking() : setPicked(new Set()))}
              >
                选几首
              </Word>
            )}
          </div>
          {picked && layout === "list" && (
            <div className={styles.picking}>
              <span role="status">选了 {pickedSongs.length} 首</span>
              <Word disabled={pickedSongs.length === 0} onClick={() => setChoosing(true)}>
                加进歌单
              </Word>
              <Word onClick={() => setPicked(new Set(filteredSongs.map(({ id }) => id)))}>
                全选
              </Word>
              <Word onClick={stopPicking}>不选了</Word>
            </div>
          )}

          {feedback && (
            <div
              role="status"
              aria-live="polite"
              className="border-l-4 border-spot bg-sheet px-4 py-2 text-body text-ink"
            >
              {feedback}
            </div>
          )}

          {filteredSongs.length === 0 ? (
            <EmptyNote
              art={songs.length === 0 ? "record" : "lens"}
              title={songs.length === 0 ? "曲库还是空的" : "没有符合条件的歌"}
              hint={
                songs.length === 0
                  ? "导入电脑里的音乐，就会排在这里。"
                  : "换个词试试，或者把上面的筛选清掉。"
              }
            >
              {songs.length === 0 ? (
                <button
                  type="button"
                  onClick={onGoToImport}
                  className="bg-ink px-5 py-2.5 text-subhead font-bold text-paper hover:bg-ink/85"
                >
                  导入本地音乐
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setFilterText("");
                    setSourceFilter("all");
                  }}
                  className="word-line border-b-2 border-current py-1 font-bold"
                >
                  看全部歌曲
                </button>
              )}
            </EmptyNote>
          ) : layout === "wall" ? (
            <RecordWall songs={filteredSongs} currentSongId={currentSongId} onPlay={handlePlay} />
          ) : (
            <div {...drag.rowsProps}>
              {filteredSongs.slice(0, rowCount).map((song, idx) => (
                <LibrarySongRow
                  key={song.id}
                  song={song}
                  index={idx}
                  isCurrent={song.id === currentSongId}
                  onPlay={handlePlay}
                  onQueueNext={handleQueueNext}
                  onEdit={setEditingSong}
                  onRemove={handleRemove}
                  isPicked={picked ? picked.has(song.id) : undefined}
                  onPick={togglePicked}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {drag.songs ? (
        <>
          <PlaylistTray songs={drag.songs} isDragging onClose={drag.cancel} />
          <DragGhost songs={drag.songs} ghostRef={drag.ghostRef} />
        </>
      ) : (
        isChoosing && (
          <PlaylistTray
            songs={pickedSongs}
            onAdded={stopPicking}
            onClose={() => setChoosing(false)}
          />
        )
      )}

      {editingSong && (
        <div
          data-library-layer=""
          role="dialog"
          aria-modal="true"
          aria-label="编辑歌曲信息"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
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
