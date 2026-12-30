"use client";

import React, { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { saveBlob } from "@/components/audio/AudioTool";
import { Word, formatArtist } from "@/components/paper/SideSheet";
import { useGlassToast } from "@/components/shared/GlassToast";
import { CoverImage, DEFAULT_COVER_SRC } from "@/components/shared/ui/CoverImage";
import type { JournalPlayEvent } from "@/lib/journal/listeningJournal";
import { relayedCover } from "@/lib/media/coverRelay";
import { currentCover } from "@/lib/media/demoCovers";
import { songMenuProps } from "@/lib/songMenu/songMenu";
import {
  buildMonth,
  drawCalendarPicture,
  monthDayText,
  monthsWithRecords,
  printEdge,
  sumCalendar,
  summaryLines,
  type CalendarDay,
} from "@/lib/stats/listeningCalendar";
import { listenedText, timeText } from "@/lib/stats/report";
import { localDay } from "@/lib/stats/viewModels";
import type { Song } from "@/types/song";
import styles from "./CalendarPage.module.css";
import pageStyles from "./ReportPages.module.css";

type EventsByDate = Record<string, JournalPlayEvent[]>;
type FindSong = (songId: string) => Song | undefined;

interface CalendarPageProps {
  eventsByDate: EventsByDate;
  /** 封面已经补好的歌；不在曲库里就没有 */
  findSong: FindSong;
  /** 印在长图上的：没有按钮 */
  still?: boolean;
  onPlay?: (song: Song) => void;
}

const WEEKDAYS = [..."一二三四五六日"];
/** 一格最多印多大（像素） */
const COVER_SIZE = 240;
const LOAD_WAIT_MS = 8000;

/** 一条记录都没有时，册子里不放这一页 */
export const hasCalendar = (eventsByDate: EventsByDate): boolean =>
  monthsWithRecords(eventsByDate).length > 0;

const loadImage = (src: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    setTimeout(() => resolve(null), LOAD_WAIT_MS);
    image.crossOrigin = "anonymous";
    image.referrerPolicy = "no-referrer";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });

/** 居中裁成正方形的小图；读不到就用默认封面 */
async function cutCover(saved: string | undefined): Promise<HTMLCanvasElement | null> {
  const cover = saved && currentCover(saved);
  const relay = cover ? relayedCover(cover) : null;
  const image =
    (cover ? await loadImage(cover) : null) ??
    (relay ? await loadImage(relay) : null) ??
    (await loadImage(DEFAULT_COVER_SRC));
  if (!image?.naturalWidth) return null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = COVER_SIZE;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  context.imageSmoothingQuality = "high";
  const [x, y] = [(image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2];
  context.drawImage(image, x, y, side, side, 0, 0, COVER_SIZE, COVER_SIZE);
  return canvas;
}

async function cutCovers(weeks: CalendarDay[][], findSong: FindSong) {
  const ids = new Set(weeks.flat().flatMap((day) => day.songId ?? []));
  const covers = new Map<string, HTMLCanvasElement>();
  await Promise.all(
    [...ids].map(async (id) => {
      const song = findSong(id);
      const cover = song && (await cutCover(song.cover));
      if (cover) covers.set(id, cover);
    })
  );
  return covers;
}

/**
 * 长图里的封面要先变成 data: 地址：转图片时网上的图可能读不到，读不到一张整张长图就没了。
 * 画长图的人先等它，再等一次渲染。
 */
let stillCovers: { key: string; ready: Promise<Map<string, string>> } | null = null;
export function prepareCalendarCovers(
  eventsByDate: EventsByDate,
  findSong: FindSong
): Promise<Map<string, string>> {
  const month = monthsWithRecords(eventsByDate).at(-1);
  if (!month) return Promise.resolve(new Map());
  const weeks = buildMonth(eventsByDate, month);
  const key = weeks
    .flat()
    .map(({ songId }) => `${songId ?? ""} ${(songId && findSong(songId)?.cover) || ""}`)
    .join("|");
  if (stillCovers?.key !== key) {
    const ready = cutCovers(weeks, findSong).then(
      (covers) =>
        new Map([...covers].map(([id, canvas]) => [id, canvas.toDataURL("image/jpeg", 0.88)]))
    );
    stillCovers = { key, ready };
  }
  return stillCovers.ready;
}

const dayLine = (day: CalendarDay) =>
  day.seconds > 0 ? listenedText(day.seconds) : "没有听歌的记录";

function DayFace({ day, cover }: { day: CalendarDay; cover: React.ReactNode }) {
  return (
    <span className={styles.face} data-heard={day.seconds > 0 || undefined}>
      {day.seconds > 0 && (
        <span
          className={styles.print}
          style={{ "--edge": `${(printEdge(day.share) * 100).toFixed(2)}%` } as React.CSSProperties}
        >
          {cover}
        </span>
      )}
      <span className={styles.number}>{day.day}</span>
    </span>
  );
}

/** 听歌日历：一个月一张，一天一格，印着当天听得最久那首的封面，听得越久印得越满 */
export function CalendarPage({ eventsByDate, findSong, still, onPlay }: CalendarPageProps) {
  const { showToast } = useGlassToast();
  const gridRef = useRef<HTMLDivElement>(null);
  const [pickedMonth, setPickedMonth] = useState<string | null>(null);
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [prints, setPrints] = useState<ReadonlyMap<string, string>>(new Map());

  const months = useMemo(() => monthsWithRecords(eventsByDate), [eventsByDate]);
  const month = pickedMonth && months.includes(pickedMonth) ? pickedMonth : months.at(-1);
  const weeks = useMemo(
    () => (month ? buildMonth(eventsByDate, month) : []),
    [eventsByDate, month]
  );

  useEffect(() => {
    if (!still) return;
    let isAlive = true;
    void prepareCalendarCovers(eventsByDate, findSong).then((ready) => {
      if (isAlive) setPrints(ready);
    });
    return () => {
      isAlive = false;
    };
  }, [still, eventsByDate, findSong]);

  // 还没到的日子不能选；钟调过，记到以后去的除外
  const days = weeks.flat().filter((day) => !day.isOutside && (!day.isFuture || day.seconds > 0));
  const found = days.findIndex((day) => day.date === pickedDate);
  const index = found < 0 ? days.findLastIndex((day) => day.seconds > 0) : found;
  const picked = days[index] as CalendarDay | undefined;

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const steps: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      ArrowUp: index - 7,
      ArrowDown: index + 7,
      Home: 0,
      End: days.length - 1,
    };
    if (!(event.key in steps)) return;
    event.preventDefault();
    event.stopPropagation();
    const next = days[steps[event.key]];
    if (!next) return;
    setPickedDate(next.date);
    gridRef.current?.querySelector<HTMLElement>(`[data-date="${next.date}"]`)?.focus();
  });
  useEffect(() => {
    // 小册子在外层直接听按键，比 React 的先到，所以这里也要直接听才拦得住
    const grid = gridRef.current;
    const onKey = (event: KeyboardEvent) => handleKey(event);
    grid?.addEventListener("keydown", onKey);
    return () => grid?.removeEventListener("keydown", onKey);
  }, [month]);

  if (!month || !picked) return null;
  const [year, monthNumber] = month.split("-").map(Number);
  const at = months.indexOf(month);
  const goMonth = (step: number) => {
    const next = months[at + step];
    if (!next) return;
    setPickedMonth(next);
    setPickedDate(null);
  };

  const save = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const canvas = document.createElement("canvas");
      drawCalendarPicture(canvas, {
        weeks,
        year,
        month: monthNumber,
        covers: await cutCovers(weeks, findSong),
        // 册子有自己的颜色，从这一页上取
        color: `rgb(${getComputedStyle(gridRef.current ?? document.documentElement).getPropertyValue("--c-field")})`,
        font: getComputedStyle(document.body).fontFamily,
      });
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
      if (!blob) throw new Error("picture failed");
      saveBlob(blob, `听歌日历 ${month}.png`);
      showToast("日历存好了", "success");
    } catch (error) {
      console.error("听歌日历没画成", error);
      showToast("没存成，再试一次", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const coverOf = ({ songId }: CalendarDay) => {
    const song = songId ? findSong(songId) : undefined;
    if (!song) return null;
    if (!still) return <CoverImage src={song.cover} alt="" sizes="96px" className="object-cover" />;
    const print = prints.get(song.id);
    return print && <img src={print} alt="" />;
  };
  const labelOf = (day: CalendarDay) => {
    const title = day.songId && findSong(day.songId)?.title;
    return [
      `${monthDayText(day.date)}${day.date === localDay(new Date()) ? "，今天" : ""}`,
      dayLine(day),
      day.songId && (title ? `最久的是「${title}」` : "最久的那首已经不在曲库里"),
    ]
      .filter(Boolean)
      .join("，");
  };

  return (
    <div className={`${pageStyles.page} ${pageStyles.scrolls}`}>
      <div className={styles.head}>
        <p className={styles.month}>
          <b>{monthNumber}</b> 月
        </p>
        <div className={styles.side}>
          <h3 className={pageStyles.heading}>听歌日历</h3>
          <p className={styles.words}>
            <span>{year} 年</span>
            {!still && months.length > 1 && (
              <>
                {/* 走到头也留着焦点，不然接着按键就没人接了 */}
                <Word aria-disabled={at === 0} onClick={() => goMonth(-1)}>
                  上个月
                </Word>
                <Word aria-disabled={at === months.length - 1} onClick={() => goMonth(1)}>
                  下个月
                </Word>
              </>
            )}
          </p>
        </div>
      </div>
      <div
        key={month}
        ref={gridRef}
        role="grid"
        aria-label={`${year} 年 ${monthNumber} 月`}
        data-tall={weeks.length > 5 || undefined}
        data-still={still || undefined}
        className={styles.grid}
      >
        <div role="row" className={styles.row}>
          {WEEKDAYS.map((name) => (
            <span key={name} role="columnheader" aria-label={`星期${name}`} className={styles.week}>
              {name}
            </span>
          ))}
        </div>
        {weeks.map((week) => (
          <div key={week[0].date} role="row" className={styles.row}>
            {week.map((day) => {
              const isPicked = !still && day.date === picked.date;
              return (
                <div
                  key={day.date}
                  role="gridcell"
                  aria-selected={isPicked || undefined}
                  className={styles.cell}
                >
                  {day.isOutside ? null : still || !days.includes(day) ? (
                    <DayFace day={day} cover={coverOf(day)} />
                  ) : (
                    <button
                      type="button"
                      data-date={day.date}
                      tabIndex={isPicked ? 0 : -1}
                      aria-label={labelOf(day)}
                      onClick={() => setPickedDate(day.date)}
                    >
                      <DayFace day={day} cover={coverOf(day)} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {still ? (
        <div className={styles.still}>
          {summaryLines(sumCalendar(weeks)).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      ) : (
        <DaySongs day={picked} findSong={findSong} onPlay={onPlay} />
      )}
      <div className={styles.foot}>
        <p className={pageStyles.note}>印得越满，听得越久。放了哪些歌最多留 90 天。</p>
        {!still && (
          <Word aria-disabled={isSaving} onClick={() => void save()}>
            存成图片
          </Word>
        )}
      </div>
    </div>
  );
}

/** 选中的那天放了哪些歌 */
function DaySongs({
  day,
  findSong,
  onPlay,
}: Pick<CalendarPageProps, "findSong" | "onPlay"> & { day: CalendarDay }) {
  const known = day.songs.flatMap(({ songId, seconds }) => {
    const song = findSong(songId);
    return song ? [{ song, seconds }] : [];
  });
  const gone = day.songs.length - known.length;
  return (
    <div className={styles.day}>
      <p className={styles.dayHead} aria-live="polite">
        <b>{monthDayText(day.date)}</b> {dayLine(day)}
        {day.songCount > 0 && `，${day.songCount} 首歌`}
      </p>
      {day.isCut && (
        <p className={styles.soft}>这天只留着最后 {day.plays} 次放的，实际可能听得更久。</p>
      )}
      {gone > 0 && (
        <p className={styles.soft}>
          {known.length === 0
            ? "这天放的歌已经不在曲库里了。"
            : !findSong(day.songs[0].songId)
              ? `听得最久的那首已经不在曲库里了${gone > 1 ? `，一共少了 ${gone} 首` : ""}。`
              : `还有 ${gone} 首已经不在曲库里了。`}
        </p>
      )}
      {known.length > 0 && (
        <ul className={styles.songs}>
          {known.map(({ song, seconds }) => {
            const line = (
              <>
                <span className={styles.songText}>
                  <b>{song.title}</b> <span>{formatArtist(song.artist)}</span>
                </span>
                <span className={styles.time}>{timeText(seconds)}</span>
              </>
            );
            return (
              <li key={song.id} {...songMenuProps(song)}>
                {onPlay ? (
                  <button type="button" title={`放「${song.title}」`} onClick={() => onPlay(song)}>
                    {line}
                  </button>
                ) : (
                  <div>{line}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
