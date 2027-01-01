"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { sheetStyles, Word } from "@/components/paper/SideSheet";
import { useGradualCount } from "@/hooks/useGradualCount";
import { useSongSounds } from "@/hooks/useSongSounds";
import { artKindOf, drawnSongs } from "@/lib/library/playlistArt";
import { isKeepable } from "@/lib/library/keptSongs";
import { restorePlaylists } from "@/lib/library/playlistUndo";
import { openStorage } from "@/store/actions/storageActions";
import { keepSongs } from "@/store/actions/keepActions";
import { showUndo } from "@/store/actions/undoActions";
import { hasCover, useKnownCovers } from "@/hooks/useMissingCovers";
import { DEFAULT_COVER_SRC } from "@/components/shared/ui/CoverImage";
import { moveSong } from "@/lib/library/mixtape";
import { downloadPlaylist } from "@/lib/library/playlistExport";
import { PLAYLIST_PLATFORM_NAMES, type PlaylistPlatform } from "@/lib/playlists/platforms";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { useQueueStore } from "@/store/queueStore";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import type { Playlist, Song } from "@/types/song";
import { LibrarySongRow } from "../hub/LibrarySongRow";
import { MixtapeView } from "./MixtapeView";
import { PlaylistCover, playlistCovers } from "./PlaylistCover";
import { PlaylistCoverPicker } from "./PlaylistCoverPicker";
import styles from "./Playlists.module.css";

/** library 全部歌曲，downloads 下载好的歌：都是现取的，不能删也不能改 */
export type PlaylistKind = "library" | "downloads" | "own";

interface PlaylistDetailProps {
  playlist: Playlist;
  kind: PlaylistKind;
  isResyncing: boolean;
  onResync: (origin: NonNullable<Playlist["origin"]>) => void;
  onDelete: (id: string) => void;
  onRemoveSong: (playlistId: string, songId: string) => void;
  onChange: (id: string, change: Partial<Playlist>) => void;
  onSay: (text: string) => void;
}

const NO_SONGS: Song[] = [];
const EMPTY_HINT: Record<PlaylistKind, string> = {
  library: "导入电脑里的音乐，就会排在这里。",
  downloads: "下载好的歌会排在这里。",
  own: "在任意一首歌上点右键，手机上长按，选「加进歌单」。",
};

/** 一张歌单：大封面、名字、几个动作和曲目 */
export function PlaylistDetail({
  playlist,
  kind,
  isResyncing,
  onResync,
  onDelete,
  onRemoveSong,
  onChange,
  onSay,
}: PlaylistDetailProps) {
  const { id, title, origin } = playlist;
  // 存着的歌单不带大封面，从曲库里借
  const songs = useKnownCovers(playlist.songs);
  const covers = useMemo(
    () => playlistCovers({ cover: playlist.cover, songs }),
    [playlist.cover, songs]
  );

  const playQueue = useAudioStore((state) => state.playQueue);
  const insertNext = useQueueStore((state) => state.insertNext);
  const currentSongId = usePlayerStore((state) => state.currentSong?.id);
  const addBatchDownloads = useOfflineDownloadStore((state) => state.addBatchDownloads);
  const offlineRecords = useOfflineDownloadStore((state) => state.offlineRecords);
  const offlineIds = useMemo(
    () => new Set(offlineRecords.map(({ songId }) => String(songId))),
    [offlineRecords]
  );

  const [query, setQuery] = useState("");
  const [isExporting, setExporting] = useState(false);
  const [isPickingCover, setPickingCover] = useState(false);
  const tapeWordRef = useRef<HTMLButtonElement>(null);
  /** 排成两面之前的顺序；null 是没在排 */
  const [tapeFrom, setTapeFrom] = useState<Song[] | null>(null);
  /** null 是没在挑歌 */
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return songs;
    return songs.filter((song) =>
      [song.title, song.artist, song.album].some((text) => text?.toLowerCase().includes(q))
    );
  }, [songs, query]);
  const rowCount = useGradualCount(visible.length);

  const play = useCallback((index: number) => playQueue(visible, index), [playQueue, visible]);
  const queueNext = useCallback(
    (song: Song) => {
      insertNext(song);
      onSay(`下一首放《${song.title}》`);
    },
    [insertNext, onSay]
  );
  const remove = useCallback((song: Song) => onRemoveSong(id, song.id), [onRemoveSong, id]);
  const pick = useCallback(
    (song: Song) =>
      setPicked((current) => {
        const next = new Set(current);
        if (!next.delete(String(song.id))) next.add(String(song.id));
        return next;
      }),
    []
  );

  const download = (list: Song[]) => {
    const missing = list.filter((song) => !offlineIds.has(String(song.id)));
    if (missing.length === 0) {
      onSay("这些歌都已经下载好了");
      return;
    }
    addBatchDownloads(missing);
    onSay(`开始下载 ${missing.length} 首，进度在「存储」里看`);
  };
  const save = (format: "m3u8" | "csv") => {
    downloadPlaylist(title, playlist.songs, format);
    setExporting(false);
    if (format === "csv") {
      onSay("已导出表格，能用 Excel 打开");
      return;
    }
    // 本机的歌没有别的播放器能打开的地址，要说清楚
    const portable = playlist.songs.filter(({ audioUrl }) => /^https?:/i.test(audioUrl ?? ""));
    const stuck = playlist.songs.length - portable.length;
    onSay(
      stuck > 0 ? `已导出播放列表，其中 ${stuck} 首在别的播放器里放不了` : "已导出播放列表文件"
    );
  };

  const pickedSongs = picked ? songs.filter((song) => picked.has(String(song.id))) : [];
  const isAllPicked =
    picked !== null && visible.length > 0 && visible.every((song) => picked.has(String(song.id)));
  const togglePickAll = () =>
    setPicked((current) => {
      const next = new Set(current);
      for (const song of visible) {
        if (isAllPicked) next.delete(String(song.id));
        else next.add(String(song.id));
      }
      return next;
    });

  const collage = useMemo(() => playlistCovers({ songs }), [songs]);
  const heard = useMemo(
    () => (isPickingCover ? drawnSongs("lines", songs).map((index) => songs[index]) : NO_SONGS),
    [isPickingCover, songs]
  );
  const sounds = useSongSounds(heard);
  const closePicker = useCallback(() => setPickingCover(false), []);
  const changeCover = (cover: string | null) => {
    const before = playlist.cover;
    onChange(id, { cover: cover ?? DEFAULT_COVER_SRC });
    // 平台带来的封面这里挑不回来，要能反悔
    if (hasCover(before) && !artKindOf(before)) {
      showUndo("换掉了原来的封面", () => {
        restorePlaylists((lists) =>
          lists.map((item) => (item.id === id ? { ...item, cover: before } : item))
        );
      });
    }
  };

  const isReordered = tapeFrom?.some(({ id: was }, index) => was !== playlist.songs[index]?.id);

  const from =
    origin && (PLAYLIST_PLATFORM_NAMES[origin.platform as PlaylistPlatform] ?? origin.platform);
  const hasSongs = songs.length > 0;

  return (
    <article aria-label={title} className={styles.detail}>
      <header className={styles.head}>
        <PlaylistCover covers={covers} sizes="260px" priority className={styles.cover} />
        <div className={styles.about}>
          <h2 className={styles.name} title={title}>
            {title}
          </h2>
          <p className={styles.soft}>
            {songs.length} 首{from && `，来自${from}`}
          </p>
          {playlist.description && !tapeFrom && (
            <p className={styles.note}>{playlist.description}</p>
          )}
          <div className={styles.words}>
            {hasSongs && (
              <button
                type="button"
                onClick={() => playQueue(songs, 0)}
                className={sheetStyles.solid}
              >
                播放全部
              </button>
            )}
            {hasSongs && kind !== "downloads" && (
              <Word onClick={() => download(songs)}>下载到本机</Word>
            )}
            {hasSongs && (
              <Word aria-expanded={isExporting} onClick={() => setExporting((value) => !value)}>
                导出
              </Word>
            )}
            {hasSongs && kind !== "downloads" && (
              <Word
                aria-pressed={picked !== null}
                onClick={() => {
                  setTapeFrom(null);
                  setPicked((current) => (current ? null : new Set()));
                }}
              >
                选几首
              </Word>
            )}
            {hasSongs && (
              <Word
                ref={tapeWordRef}
                aria-pressed={tapeFrom !== null}
                onClick={() => {
                  setPicked(null);
                  setTapeFrom((current) => (current ? null : playlist.songs));
                }}
              >
                排成两面
              </Word>
            )}
            {kind === "own" && (
              <Word
                aria-expanded={isPickingCover}
                onClick={() => setPickingCover((value) => !value)}
              >
                换封面
              </Word>
            )}
            {origin && (
              <Word disabled={isResyncing} onClick={() => onResync(origin)}>
                {isResyncing ? "正在更新" : "更新"}
              </Word>
            )}
            {kind === "own" && <Word onClick={() => onDelete(id)}>删除歌单</Word>}
          </div>
          {isExporting && (
            <p className={styles.words}>
              <Word onClick={() => save("m3u8")}>播放列表（M3U8）</Word>
              <Word onClick={() => save("csv")}>表格（CSV）</Word>
            </p>
          )}
        </div>
      </header>

      {isPickingCover && (
        <PlaylistCoverPicker
          playlist={playlist}
          songs={songs}
          covers={collage}
          sounds={sounds}
          onPick={changeCover}
          onClose={closePicker}
        />
      )}

      {hasSongs && !tapeFrom && (
        <label className={styles.filter}>
          <Search className="h-4 w-4 shrink-0" />
          <input
            type="text"
            aria-label="在这张歌单里找歌"
            placeholder="找歌名、歌手、专辑"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      )}

      {picked && (
        <div className={styles.picking}>
          <span role="status">选了 {pickedSongs.length} 首</span>
          <Word onClick={togglePickAll} disabled={visible.length === 0}>
            {isAllPicked ? "全不选" : "全选"}
          </Word>
          <Word
            disabled={pickedSongs.length === 0}
            onClick={() => {
              download(pickedSongs);
              setPicked(null);
            }}
          >
            下载选中的
          </Word>
          {kind !== "library" && songs.some(isKeepable) && (
            <Word
              disabled={!pickedSongs.some(isKeepable)}
              onClick={() => {
                if (keepSongs(pickedSongs.filter(isKeepable))) setPicked(null);
              }}
            >
              收进曲库
            </Word>
          )}
          <Word onClick={() => setPicked(null)}>不选了</Word>
        </div>
      )}

      {!hasSongs ? (
        <EmptyNote
          art="record"
          title={kind === "library" ? "曲库还是空的" : "这张歌单还没有歌"}
          hint={EMPTY_HINT[kind]}
        >
          {kind === "library" && <Word onClick={() => openStorage("import")}>去导入音乐</Word>}
        </EmptyNote>
      ) : tapeFrom ? (
        <>
          {isReordered && (
            <p className={styles.picking}>
              <span>顺序改过了</span>
              <Word onClick={() => onChange(id, { songs: tapeFrom })}>恢复原来的顺序</Word>
            </p>
          )}
          <MixtapeView
            playlist={playlist}
            songs={songs}
            currentSongId={currentSongId}
            canEdit={kind === "own"}
            onPlay={(index) => playQueue(songs, index)}
            onMove={(moved, to) => onChange(id, { songs: moveSong(playlist.songs, moved, to) })}
            onSaveNote={(description) => onChange(id, { description })}
            onClose={() => {
              setTapeFrom(null);
              tapeWordRef.current?.focus();
            }}
          />
        </>
      ) : visible.length === 0 ? (
        <EmptyNote art="lens" title="这张歌单里没有找到" hint="换个词试试。">
          <Word onClick={() => setQuery("")}>看全部</Word>
        </EmptyNote>
      ) : (
        <div data-list>
          {visible.slice(0, rowCount).map((song, index) => (
            <LibrarySongRow
              key={song.id}
              song={song}
              index={index}
              isCurrent={song.id === currentSongId}
              onPlay={play}
              onQueueNext={queueNext}
              onRemove={kind === "own" ? remove : undefined}
              removeLabel="移出歌单"
              note={kind !== "downloads" && offlineIds.has(String(song.id)) ? "已下载" : undefined}
              isPicked={picked ? picked.has(String(song.id)) : undefined}
              onPick={pick}
            />
          ))}
        </div>
      )}
    </article>
  );
}
