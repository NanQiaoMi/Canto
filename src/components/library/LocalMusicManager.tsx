"use client";

import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AskFirst } from "@/components/paper/AskFirst";
import { Waiting } from "@/components/paper/Waiting";
import { PageShown, useGradualCount } from "@/hooks/useGradualCount";
import { isOnlineSong } from "@/hooks/useOfflineCache";
import { readLibraryInfos } from "@/services/pendingRemovals";
import { startImport, watchImport } from "@/store/actions/importActions";
import { removeFromLibrary, removeSongsFromLibrary } from "@/store/actions/libraryActions";
import { showToast } from "@/store/actions/uiActions";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useQueueStore } from "@/store/queueStore";
import { selectImportSongs, selectSongs } from "@/store/selectors/playlistSelectors";
import type { Song } from "@/types/song";
import { storedMusicToSong } from "@/utils/storedMusicToSong";
import { LibrarySongRow } from "./hub/LibrarySongRow";
import { SongEditSheet } from "./hub/SongEditSheet";
import { ImportStage } from "./ImportStage";
import styles from "./Import.module.css";

interface LocalMusicManagerProps {
  /** 拖到曲库页任意位置的文件，由外层转交 */
  droppedFiles?: File[] | null;
  onDropHandled?: () => void;
}

export const LocalMusicManager = React.memo(function LocalMusicManager({
  droppedFiles,
  onDropHandled,
}: LocalMusicManagerProps) {
  const isShown = useContext(PageShown);
  const importSongs = usePlaylistStore(selectImportSongs);
  const playlistSongs = usePlaylistStore(selectSongs);
  const playQueue = useAudioStore((state) => state.playQueue);
  const insertNext = useQueueStore((state) => state.insertNext);
  const currentSongId = usePlayerStore((state) => state.currentSong?.id);
  /** null 是还没读出来 */
  const [storedSongs, setStoredSongs] = useState<Song[] | null>(null);
  // 刚改过信息的，记录还在写，以曲库里的样子为准
  const localSongs = useMemo(() => {
    if (!storedSongs) return null;
    const listed = new Map(playlistSongs.map((song) => [song.id, song]));
    return storedSongs.map((song) => listed.get(song.id) ?? song);
  }, [storedSongs, playlistSongs]);
  const [isUnreadable, setUnreadable] = useState(false);
  const [editing, setEditing] = useState<Song[] | null>(null);
  const editOne = useCallback((song: Song) => setEditing([song]), []);
  const stopEditing = useCallback(() => setEditing(null), []);
  const rowCount = useGradualCount(localSongs?.length ?? 0);

  const loadStoredMusic = useCallback(async () => {
    try {
      const songs = (await readLibraryInfos()).map(storedMusicToSong);
      // 网上的歌存下的文件也在同一处，归「存储」里的「离线」管，不算导入的
      const online = new Set(playlistSongs.filter(isOnlineSong).map(({ id }) => id));
      // 刚导入的排在前面
      setStoredSongs(
        songs
          .filter(({ id }) => !online.has(id))
          .sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0))
      );
      setUnreadable(false);
      const listed = new Set(playlistSongs.map(({ id }) => id));
      const missing = songs.filter(({ id }) => !listed.has(id));
      if (missing.length > 0) importSongs(missing);
    } catch (error) {
      console.error("[LocalMusicManager] 没读出导入过的歌", error);
      setUnreadable(true);
    }
  }, [importSongs, playlistSongs]);

  // 打开时读一遍；曲库变了，等这一页看得见时再读
  useEffect(() => {
    if (!isShown) return;
    const timeout = window.setTimeout(() => void loadStoredMusic(), 0);
    return () => window.clearTimeout(timeout);
  }, [isShown, loadStoredMusic]);
  useEffect(() => (isShown ? watchImport() : undefined), [isShown]);

  useEffect(() => {
    if (!droppedFiles) return;
    const timer = window.setTimeout(() => {
      void startImport(droppedFiles).finally(() => onDropHandled?.());
    }, 0);
    return () => window.clearTimeout(timer);
  }, [droppedFiles, onDropHandled]);

  const play = useCallback(
    (index: number) => localSongs && playQueue(localSongs, index),
    [localSongs, playQueue]
  );
  const playNext = useCallback(
    (song: Song) => {
      insertNext(song);
      showToast(`下一首放《${song.title}》`, "success");
    },
    [insertNext]
  );
  const count = localSongs?.length ?? 0;

  return (
    <div>
      <ImportStage />
      {isUnreadable ? (
        <p role="alert" className={styles.error}>
          没读出导入过的歌，歌还在。刷新页面再看看。
        </p>
      ) : localSongs === null ? (
        <Waiting className="justify-center py-12 text-soft">正在读导入过的歌</Waiting>
      ) : (
        count > 0 && (
          <>
            <div className={styles.listHead}>
              <h2>导入过 {count} 首</h2>
              <AskFirst
                label="都拿掉"
                question={`会从曲库拿掉导入的 ${count} 首，歌单和喜欢的歌里的也一起拿掉。电脑上的原文件不动，想要时再导入。`}
                yes={`拿掉 ${count} 首`}
                onYes={() => removeSongsFromLibrary(localSongs)}
              />
            </div>
            {localSongs.slice(0, rowCount).map((song, index) => (
              <LibrarySongRow
                key={song.id}
                song={song}
                index={index}
                isCurrent={song.id === currentSongId}
                onPlay={play}
                onQueueNext={playNext}
                onEdit={editOne}
                onRemove={removeFromLibrary}
                removeLabel="从曲库拿掉"
              />
            ))}
          </>
        )
      )}
      <SongEditSheet songs={editing} onClose={stopEditing} />
    </div>
  );
});
