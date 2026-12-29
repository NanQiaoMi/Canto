"use client";

import React, { useState, useMemo } from "react";
import { SongRow, Word, formatArtist, sheetStyles } from "@/components/paper/SideSheet";
import { useKnownCovers } from "@/hooks/useMissingCovers";
import { useQueueStore, type HistorySong } from "@/store/queueStore";
import { useAudioStore } from "@/store/audioStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { useUIStore } from "@/store/uiStore";
import { formatTime } from "@/utils/formatTime";
import {
  resolveHistoryPlaybackSong,
  resolvePlayableHistorySongs,
} from "@/lib/history/historyPlayback";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { hasPlayableAudioSource } from "@/lib/audio/playableAudioSource";

/**
 * 「听歌记录」面板的「最近播放」页签（PR-4 由原 HistoryPanel 抽出，行为不变）：
 * 按日期分组的 queueStore.history，支持单曲播放 / 加入队列 / 整天重播 / 清空。
 */
export const RecentPlaysTab: React.FC = () => {
  const history = useKnownCovers(useQueueStore((state) => state.history));
  const clearHistory = useQueueStore((state) => state.clearHistory);
  const addToQueue = useQueueStore((state) => state.addToQueue);
  const librarySongs = usePlaylistStore(selectSongs);
  const playSong = useAudioStore((state) => state.playSong);
  const playQueue = useAudioStore((state) => state.playQueue);
  const showToast = useUIStore((state) => state.showToast);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const groupedHistory = useMemo(() => {
    const groups: Record<string, HistorySong[]> = {};
    history.forEach((song) => {
      const date = new Date(song.playedAt);
      const dateKey = date.toLocaleDateString("zh-CN", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
      if (!groups[dateKey]) groups[dateKey] = [];
      groups[dateKey].push(song);
    });
    return groups;
  }, [history]);

  const dates = Object.keys(groupedHistory).sort(
    (a, b) => new Date(b).getTime() - new Date(a).getTime()
  );

  const handlePlay = (song: HistorySong) => {
    const resolvedSong = resolveHistoryPlaybackSong(song, librarySongs);
    if (!hasPlayableAudioSource(resolvedSong)) {
      showToast("这首歌的文件找不到了，请重新导入。", "warning");
      return;
    }

    playSong(resolvedSong);
  };

  const handleAddToQueue = (song: HistorySong) => {
    const resolvedSong = resolveHistoryPlaybackSong(song, librarySongs);
    if (!hasPlayableAudioSource(resolvedSong)) {
      showToast("这首歌的文件找不到了，请重新导入。", "warning");
      return;
    }

    addToQueue(resolvedSong);
  };

  /** 文件找不到的歌放不了，也就没有菜单 */
  const menuSongOf = (song: HistorySong) => {
    const resolvedSong = resolveHistoryPlaybackSong(song, librarySongs);
    return hasPlayableAudioSource(resolvedSong) ? resolvedSong : undefined;
  };

  const handleReplayAll = (dateKey: string) => {
    const songs = groupedHistory[dateKey];
    if (!songs?.length) return;

    const playableSongs = resolvePlayableHistorySongs(songs, librarySongs);
    if (playableSongs.length === 0) {
      showToast("这一天听的歌都找不到文件了，请重新导入。", "warning");
      return;
    }

    playQueue(playableSongs, 0);
  };

  if (history.length === 0) {
    return <EmptyNote art="rings" title="还没有放过歌" hint="放一首歌，这里就会记下来。" />;
  }

  const shownDates = selectedDate && groupedHistory[selectedDate] ? [selectedDate] : dates;

  return (
    <>
      <div className={`${sheetStyles.sub} items-center`}>
        {dates.length > 1 ? (
          <select
            aria-label="看哪一天"
            value={selectedDate ?? ""}
            onChange={(event) => setSelectedDate(event.target.value || null)}
            className={`${sheetStyles.box} !w-auto text-ink`}
          >
            <option value="">所有日子</option>
            {dates.map((date) => (
              <option key={date} value={date}>
                {date}
              </option>
            ))}
          </select>
        ) : (
          <span>最近放过的 {history.length} 首</span>
        )}
        <Word onClick={clearHistory}>清空</Word>
      </div>
      {shownDates.map((date) => (
        <section key={date}>
          <div className="flex items-baseline justify-between gap-4">
            <h3 className={sheetStyles.group}>{date}</h3>
            <Word onClick={() => handleReplayAll(date)}>再放一遍</Word>
          </div>
          {groupedHistory[date]?.map((song, index) => (
            <SongRow
              key={`${song.id}-${index}`}
              song={menuSongOf(song)}
              title={song.title}
              note={formatArtist(song.artist)}
              cover={song.cover}
              meta={formatTime(song.duration)}
              onClick={() => handlePlay(song)}
              tools={<Word onClick={() => handleAddToQueue(song)}>加到接着放</Word>}
            />
          ))}
        </section>
      ))}
    </>
  );
};
