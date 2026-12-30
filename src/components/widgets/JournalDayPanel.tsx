"use client";

import React, { useMemo, useState } from "react";
import { albumBeside } from "@/lib/library/albumName";
import { SideSheet, SongRow, formatArtist, sheetStyles } from "@/components/paper/SideSheet";
import { buildJournalSongRows } from "@/lib/journal/listeningJournal";
import { listenedText, timeText } from "@/lib/stats/report";
import { useListeningJournalStore } from "@/store/listeningJournalStore";
import { usePlaylistStore } from "@/store/playlistStore";

interface JournalDayPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const MOOD_NAMES: Record<string, string> = {
  neutral: "平和",
  uplift: "明亮有劲",
  intense: "激烈",
  soft: "柔和",
  "low-key": "低沉安静",
  bright: "明亮",
  reflective: "沉静",
};

function formatDay(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return day ? `${year} 年 ${month} 月 ${day} 日` : date;
}

/** 某一天听了什么，可以留一句话 */
export function JournalDayPanel({ isOpen, onClose }: JournalDayPanelProps) {
  const date = useListeningJournalStore((state) => state.selectedDate);
  const day = useListeningJournalStore((state) => state.days[state.selectedDate]);
  const events = useListeningJournalStore((state) => state.eventsByDate[state.selectedDate]);
  const appendNote = useListeningJournalStore((state) => state.appendNote);
  const songs = usePlaylistStore((state) => state.songs);
  const [savedText, setSavedText] = useState<string | null>(null);

  const topSongs = useMemo(
    () => buildJournalSongRows((day?.topSongIds || []).slice(0, 5), songs, events || []),
    [day?.topSongIds, songs, events]
  );

  const saveNote = (value: string) => {
    const text = value.trim();
    if (text === (day?.note || "")) return;
    appendNote(date, text);
    setSavedText(text ? "写好了" : "已清空");
  };

  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="这一天">
      <p className={sheetStyles.sub}>{formatDay(date)}</p>
      <div className={`${sheetStyles.body} mt-4 pb-6`}>
        <div className={sheetStyles.now}>
          <div className={sheetStyles.text}>
            <b className={sheetStyles.big}>
              {topSongs.length || day?.totalMinutes
                ? listenedText((day?.totalMinutes ?? 0) * 60)
                : "没有听歌"}
            </b>
            {day?.dominantMood && (
              <span>多半是{MOOD_NAMES[day.dominantMood] || day.dominantMood}的歌</span>
            )}
          </div>
        </div>

        <h3 className={sheetStyles.group}>听得最多的</h3>
        {topSongs.length === 0 && <p className="text-soft">这一天还没有记录。</p>}
        {topSongs.map((song, index) => (
          <SongRow
            key={song.id}
            song={songs.find((item) => item.id === song.id)}
            noCover
            number={index + 1}
            title={song.title}
            note={[formatArtist(song.artist), albumBeside(song), song.missing && "已经不在曲库里"]
              .filter(Boolean)
              .join("，")}
            meta={`${song.playCount} 次，${timeText(song.totalMinutes * 60)}`}
          />
        ))}

        <h3 className={sheetStyles.group}>留一句话</h3>
        <input
          key={date}
          aria-label="留一句话"
          defaultValue={day?.note || ""}
          onBlur={(event) => saveNote(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            saveNote(event.currentTarget.value);
          }}
          maxLength={120}
          placeholder="这天听歌的感觉"
          className={`${sheetStyles.field} shrink-0`}
        />
        <p role="status" aria-live="polite" className="mt-2 text-body text-soft">
          {savedText || "按回车或点别处就会存下"}
        </p>
      </div>
    </SideSheet>
  );
}
