"use client";

import React, { useEffect, useEffectEvent, useRef } from "react";
import { saveBlob } from "@/components/audio/AudioTool";
import { useGlassToast } from "@/components/shared/GlassToast";
import { engraveDiscPicture } from "@/components/social/PaperPosters";
import { REPORT_SPANS, dayText, type ListeningReport, type ReportSong } from "@/lib/stats/report";
import { localDay } from "@/lib/stats/viewModels";
import { playQueue, playSong } from "@/store/actions/playbackActions";
import { createPlaylistOf } from "@/store/actions/songMenuActions";
import { useListeningJournalStore } from "@/store/listeningJournalStore";
import type { Song } from "@/types/song";
import { Booklet, type BookletPage } from "./Booklet";
import { CalendarPage, hasCalendar, prepareCalendarCovers } from "./CalendarPage";
import {
  ArtistsPage,
  CoverPage,
  EndPage,
  HoursPage,
  MoodPage,
  RingsPage,
  SongsPage,
  TopSongPage,
  TotalPage,
  WritingPage,
  WritingText,
  type ReportWriting,
} from "./ReportPages";
import styles from "./ReportPages.module.css";
import { drawLongPicture } from "./longPicture";
import { useDiscPicture, useFindSong, useLibrarySong } from "./useReport";

interface ReportBookletProps {
  report: ListeningReport;
  /** AI 写好的那一段；没写就不进长图 */
  writing: ReportWriting | null;
  /** 册子里 AI 那一页的内容，带「写一份」 */
  writingPage: React.ReactNode;
  isPrinting: boolean;
  onPrinted: () => void;
}

/** 有记录的页才印 */
export function ReportBooklet({
  report,
  writing,
  writingPage,
  isPrinting,
  onPrinted,
}: ReportBookletProps) {
  const { showToast } = useGlassToast();
  const findSong = useFindSong();
  const librarySong = useLibrarySong();
  const eventsByDate = useListeningJournalStore((state) => state.eventsByDate);
  const printRef = useRef<HTMLDivElement>(null);
  const top = report.songs[0] as ReportSong | undefined;
  const topSong = top && (findSong(top) ?? top.song);
  const disc = useDiscPicture(topSong);
  const playable = report.songs.flatMap((item) => findSong(item) ?? []);
  const today = localDay(new Date());
  const spanName = REPORT_SPANS.find(([id]) => id === report.span)![1];

  const keep = () => {
    const title = `${spanName === "全部" ? "" : spanName}放得最多的歌 ${today}`;
    if (!createPlaylistOf(title, playable, `存成了歌单「${title}」`)) {
      showToast("没存成，浏览器的空间可能满了", "error");
    }
  };

  /** isStill：印在长图上的，没有按钮 */
  const buildPages = (isStill: boolean): BookletPage[] => {
    const pages: (BookletPage | false | null | undefined)[] = [
      { id: "cover", name: "封面", content: <CoverPage report={report} disc={disc} /> },
      { id: "total", name: "一共听了", content: <TotalPage report={report} /> },
      top && {
        id: "top",
        name: "最多的一首",
        content: (
          <TopSongPage
            report={report}
            disc={disc}
            onPlay={!isStill && findSong(top) ? () => playSong(findSong(top) as Song) : undefined}
          />
        ),
      },
      report.songs.length > 1 && {
        id: "songs",
        name: "歌",
        content: isStill ? (
          <SongsPage report={report} />
        ) : (
          <SongsPage
            report={report}
            resolve={findSong}
            onPlay={(song) => playQueue(playable, playable.indexOf(song))}
            onPlayAll={playable.length > 0 ? () => playQueue(playable) : undefined}
            onKeep={keep}
          />
        ),
      },
      report.artists.length > 1 && {
        id: "artists",
        name: "歌手",
        content: <ArtistsPage report={report} />,
      },
      report.hours && { id: "hours", name: "几点听", content: <HoursPage report={report} /> },
      report.days.length > 0 && {
        id: "rings",
        name: "年轮",
        content: <RingsPage report={report} still={isStill} />,
      },
      hasCalendar(eventsByDate) && {
        id: "calendar",
        name: "日历",
        content: (
          <CalendarPage
            eventsByDate={eventsByDate}
            findSong={librarySong}
            still={isStill}
            onPlay={playSong}
          />
        ),
      },
      report.moods && { id: "moods", name: "心情", content: <MoodPage report={report} /> },
      (!isStill || writing) && {
        id: "writing",
        name: "AI 写的",
        content: (
          <WritingPage>{isStill ? <WritingText writing={writing!} /> : writingPage}</WritingPage>
        ),
      },
      { id: "end", name: "说明", content: <EndPage madeOn={dayText(today)} /> },
    ];
    return pages.filter((page): page is BookletPage => Boolean(page));
  };

  const print = useEffectEvent(async () => {
    try {
      // 唱片在后台刻，没刻好就存会是空的
      if (topSong) await engraveDiscPicture(topSong);
      // 日历上的封面也要先取回来，不然长图里是墨块
      await prepareCalendarCovers(eventsByDate, librarySong);
      await new Promise((resolve) => setTimeout(resolve, 50));
      const pages = [...(printRef.current?.children ?? [])] as HTMLElement[];
      saveBlob(await drawLongPicture(pages), `听歌报告 ${spanName} ${today}.png`);
      showToast("长图存好了", "success");
    } catch (error) {
      console.error("听歌报告长图没画成", error);
      showToast("长图没存成，再试一次", "error");
    }
    onPrinted();
  });
  useEffect(() => {
    if (isPrinting) void print();
  }, [isPrinting]);

  return (
    <div
      className="contents"
      style={disc ? ({ "--c-field": disc.field.join(" ") } as React.CSSProperties) : undefined}
    >
      <Booklet pages={buildPages(false)} label="听歌报告" />
      {isPrinting && (
        <div ref={printRef} aria-hidden="true" inert className={`paper ${styles.print}`}>
          {buildPages(true).map((page) => (
            <div key={page.id} className={styles.printPage}>
              {page.content}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
