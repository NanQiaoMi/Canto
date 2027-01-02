"use client";

import React, { useMemo, useState } from "react";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { SideSheet, SongRow, Word, formatArtist, sheetStyles } from "@/components/paper/SideSheet";
import { useListeningHistory } from "@/hooks/useListeningHistory";
import { useKnownCovers } from "@/hooks/useMissingCovers";
import { getIsoDate } from "@/lib/journal/listeningJournal";
import { useAudioStore } from "@/store/audioStore";
import { useListeningJournalStore } from "@/store/listeningJournalStore";
import { usePanelStore } from "@/store/panelStore";
import { useStatsAchievementsStore } from "@/store/statsAchievementsStore";
import { summarizeListeningStats } from "@/utils/listeningInsights";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { HistoryTimeline } from "./history/HistoryTimeline";

interface ListeningHistoryProps {
  isOpen: boolean;
  onClose: () => void;
}

/** 听歌记录：一天天的时间线，和放得最多的排行 */
const TABS = [
  ["days", "一天天看"],
  ["rankings", "排行"],
] as const;
const VIEWS = [
  ["songs", "歌曲"],
  ["artists", "歌手"],
] as const;
const PERIODS = [
  ["week", "本周"],
  ["month", "本月"],
] as const;
const BOARDS = [
  ["hot", "放得最多"],
  ["replay", "听得最久"],
] as const;

const TREND_COPY: Record<string, string> = { rising: "最近听得更多了", cooling: "最近听得少了" };

const formatDuration = (ms: number): string => {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  if (hours > 0) return `${hours} 小时 ${minutes % 60} 分钟`;
  if (minutes > 0) return `${minutes} 分钟`;
  return `${seconds} 秒`;
};

export const ListeningHistory: React.FC<ListeningHistoryProps> = ({ isOpen, onClose }) => {
  const openPanel = usePanelStore((state) => state.openPanel);
  const setSelectedDate = useListeningJournalStore((state) => state.setSelectedDate);
  const openToday = () => {
    // 日记会记住上次看的那天，不设就停在旧日期
    setSelectedDate(getIsoDate());
    openPanel("listeningJournal");
  };
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("days");

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="听歌记录"
      width={720}
      actions={<Word onClick={openToday}>写今天的日记</Word>}
    >
      <div className="mt-4 shrink-0">
        <TextTabs label="听歌记录" value={tab} options={TABS} onChange={setTab} />
      </div>
      {tab === "days" ? (
        <HistoryTimeline />
      ) : (
        <div className={`${sheetStyles.body} custom-scrollbar pb-6`}>
          <Rankings />
        </div>
      )}
    </SideSheet>
  );
};

function Rankings() {
  const { getWeeklyRanking, getMonthlyRanking, getTopArtists } = useListeningHistory();
  const playQueue = useAudioStore((state) => state.playQueue);
  const listeningStats = useStatsAchievementsStore((state) => state.listeningStats);
  const [view, setView] = useState<(typeof VIEWS)[number][0]>("songs");
  const [period, setPeriod] = useState<(typeof PERIODS)[number][0]>("week");
  const [board, setBoard] = useState<(typeof BOARDS)[number][0]>("hot");
  const summary = summarizeListeningStats(listeningStats);

  const songRanking = useMemo(() => {
    const ranking = period === "week" ? getWeeklyRanking() : getMonthlyRanking();
    if (board === "replay") {
      return ranking
        .slice()
        .sort((a, b) => b.totalListenTime - a.totalListenTime || b.playCount - a.playCount);
    }
    return ranking;
  }, [period, board, getWeeklyRanking, getMonthlyRanking]);
  const rankedSongs = useMemo(() => songRanking.map((record) => record.song), [songRanking]);
  const covered = useKnownCovers(rankedSongs);
  const artistRanking = useMemo(() => getTopArtists(period), [period, getTopArtists]);

  return (
    <>
      {listeningStats.totalPlayCount > 0 && (
        <p className={sheetStyles.sub}>
          常在{summary.dominantPeriod.replace("型", "").replace("白昼", "白天")}听歌，
          {summary.dominantGenres.length > 0 && `听${summary.dominantGenres.join("、")}最多，`}
          {TREND_COPY[summary.trend] ?? "和之前听得差不多"}。
        </p>
      )}
      <div className="mb-3 mt-4 flex flex-wrap gap-x-10 gap-y-2">
        <TextTabs label="看歌曲还是歌手" value={view} options={VIEWS} onChange={setView} />
        <TextTabs label="时间" value={period} options={PERIODS} onChange={setPeriod} />
        {view === "songs" && (
          <TextTabs label="怎么排" value={board} options={BOARDS} onChange={setBoard} />
        )}
      </div>

      {view === "songs" ? (
        songRanking.length === 0 ? (
          <EmptyNote art="rings" title="还没有听歌记录" hint="放几首歌，这里就会排出名次。" />
        ) : (
          songRanking.map((record, index) => (
            <SongRow
              key={record.songId}
              song={record.song}
              number={index + 1}
              title={record.song.title}
              note={`${formatArtist(record.song.artist)}，共 ${formatDuration(record.totalListenTime)}`}
              cover={covered[index]?.cover}
              meta={`${period === "week" ? record.weekPlayCount : record.monthPlayCount} 次`}
              onClick={() => playQueue(rankedSongs, index)}
            />
          ))
        )
      ) : artistRanking.length === 0 ? (
        <EmptyNote art="rings" title="还没有歌手排行" hint="放几首歌，这里就会排出名次。" />
      ) : (
        artistRanking.map((artist, index) => (
          <SongRow
            key={artist.artist}
            noCover
            number={index + 1}
            title={formatArtist(artist.artist)}
            note={`${artist.songs.size} 首歌，共 ${formatDuration(artist.totalListenTime)}`}
            meta={`${artist.playCount} 次`}
          />
        ))
      )}
    </>
  );
}
