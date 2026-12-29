"use client";

import React, { useMemo, useState } from "react";
import { saveBlob } from "@/components/audio/AudioTool";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { SongRow, Word, formatArtist, sheetStyles } from "@/components/paper/SideSheet";
import { useGlassToast } from "@/components/shared/GlassToast";
import { buildJournalSongRows } from "@/lib/journal/listeningJournal";
import { RINGS_SIZE, buildRings, drawRingsPicture, ringAt, type RingDay } from "@/lib/stats/rings";
import { fillRecentDays, localDay } from "@/lib/stats/viewModels";
import { useListeningJournalStore } from "@/store/listeningJournalStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useStatsAchievementsStore } from "@/store/statsAchievementsStore";

const SPANS = [
  ["30", "30 天"],
  ["90", "90 天"],
] as const;
/** 字不变大，手指能按到 44 像素 */
const EASY_TAP = "before:absolute before:-inset-2.5";
const MIDDLE = RINGS_SIZE / 2;

const dateParts = (date: string) => date.split("-").map(Number);
const longDay = (date: string) => {
  const [year, month, day] = dateParts(date);
  return `${year} 年 ${month} 月 ${day} 日`;
};
const shortDay = (date: string) => {
  const [, month, day] = dateParts(date);
  return `${month} 月 ${day} 日`;
};
const listened = (plays: number, seconds: number) => {
  const minutes = Math.round(seconds / 60);
  if (minutes === 0) return `放了 ${plays} 次，听了不到 1 分钟`;
  const time =
    minutes >= 60 ? `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分钟` : `${minutes} 分钟`;
  return `放了 ${plays} 次，听了 ${time}`;
};
const dayText = (day: RingDay) =>
  day.playCount > 0 ? listened(day.playCount, day.listenTime) : "这天没有听歌";

/** 年轮：一圈是一天。点一圈看那天，左右键一天一天走 */
export function ListeningRings() {
  const recorded = useStatsAchievementsStore((state) => state.listeningStats.dailyPlayData);
  const [span, setSpan] = useState<(typeof SPANS)[number][0]>("30");
  const [picked, setPicked] = useState<string | null>(null);
  const { showToast } = useGlassToast();

  const days = useMemo(() => fillRecentDays(recorded, Number(span)), [recorded, span]);
  const rings = useMemo(() => buildRings(days), [days]);
  const heard = days.filter((day) => day.playCount > 0);
  const hasOlder = (recorded || []).some((day) => day.playCount > 0 && day.date < days[0].date);

  if (heard.length === 0 && !hasOlder && span === "30") {
    return <EmptyNote art="rings" title="还没有年轮" hint="放一首歌，今天就会长出第一圈。" />;
  }

  // 没点过就看最近听歌的那天
  const wanted = picked ?? heard.at(-1)?.date;
  const found = days.findIndex((day) => day.date === wanted);
  const index = found < 0 ? days.length - 1 : found;
  const day = days[index];
  const [, month, date] = dateParts(day.date);
  const go = (next: number) => setPicked(days[Math.min(days.length - 1, Math.max(0, next))].date);

  const pickAt = (event: React.MouseEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const distance = Math.hypot(
      event.clientX - box.left - box.width / 2,
      event.clientY - box.top - box.height / 2
    );
    go(ringAt((distance / box.width) * RINGS_SIZE, days.length));
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    const steps: Record<string, number> = {
      ArrowLeft: index - 1,
      ArrowDown: index - 1,
      ArrowRight: index + 1,
      ArrowUp: index + 1,
      Home: 0,
      End: days.length - 1,
    };
    if (!(event.key in steps)) return;
    event.preventDefault();
    event.stopPropagation();
    go(steps[event.key]);
  };

  const save = () => {
    const canvas = document.createElement("canvas");
    try {
      drawRingsPicture(canvas, {
        days,
        color: `rgb(${getComputedStyle(document.documentElement).getPropertyValue("--c-field")})`,
        range: `${longDay(days[0].date)} 到 ${longDay(days.at(-1)!.date)}`,
        summary: listened(
          heard.reduce((sum, item) => sum + item.playCount, 0),
          heard.reduce((sum, item) => sum + item.listenTime, 0)
        ),
        font: getComputedStyle(document.body).fontFamily,
      });
      canvas.toBlob((blob) => {
        if (!blob) return showToast("没存成，再试一次", "error");
        saveBlob(blob, `年轮 ${days.at(-1)!.date}.png`);
        showToast("年轮存好了", "success");
      }, "image/png");
    } catch {
      showToast("没存成，再试一次", "error");
    }
  };

  return (
    <section aria-label="年轮" className="shrink-0">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="text-soft">一圈是一天，最外面是今天。线越密，听得越多。</p>
        <Word className={EASY_TAP} onClick={save}>
          存成图片
        </Word>
      </div>
      {(hasOlder || span === "90") && (
        <div className="mt-2">
          <TextTabs label="看多久" value={span} options={SPANS} onChange={setSpan} />
        </div>
      )}
      <svg
        viewBox={`0 0 ${RINGS_SIZE} ${RINGS_SIZE}`}
        role="slider"
        tabIndex={0}
        aria-label="看哪一天"
        aria-valuemin={1}
        aria-valuemax={days.length}
        aria-valuenow={index + 1}
        aria-valuetext={`${longDay(day.date)}，${dayText(day)}`}
        onKeyDown={handleKeyDown}
        onClick={pickAt}
        onPointerMove={(event) => {
          // 手指要能从这里往下滚，所以只有鼠标能按住拖
          if (event.pointerType === "mouse" && event.buttons === 1) pickAt(event);
        }}
        className="mx-auto mt-4 block w-full max-w-[440px] cursor-pointer select-none rounded-full"
        fill="none"
      >
        <circle
          cx={MIDDLE}
          cy={MIDDLE}
          r={rings[index].radius}
          strokeWidth={Math.max(rings[index].width + 1.5, 5)}
          className="stroke-field"
        />
        {rings.map(({ day: { date: key }, radius, width, lines }, ring) => (
          <circle
            key={key}
            cx={MIDDLE}
            cy={MIDDLE}
            r={radius}
            strokeWidth={lines ? width : 0.6}
            strokeDasharray={lines ? `1.1 ${(radius * Math.PI * 2) / lines - 1.1}` : undefined}
            transform={`rotate(-90 ${MIDDLE} ${MIDDLE})`}
            className={ring === index ? "stroke-field-on" : lines ? "stroke-ink" : "stroke-ink/30"}
          />
        ))}
        <circle cx={MIDDLE} cy={MIDDLE} r={54} className="fill-field" />
        <text
          x={MIDDLE}
          y={MIDDLE}
          textAnchor="middle"
          fontWeight={900}
          fontSize={42}
          className="fill-field-on"
        >
          <tspan x={MIDDLE} dy={8}>
            {date}
          </tspan>
          <tspan x={MIDDLE} dy={22} fontSize={16} fontWeight={700}>
            {month} 月
          </tspan>
        </text>
      </svg>
      <div className="mt-4 flex items-center justify-between gap-4">
        <Word className={EASY_TAP} disabled={index === 0} onClick={() => go(index - 1)}>
          前一天
        </Word>
        <p className="break-keep text-center" aria-live="polite">
          <b>{shortDay(day.date)}</b>
          <br />
          {dayText(day).replaceAll(" ", "\u00a0")}
        </p>
        <Word
          className={EASY_TAP}
          disabled={index === days.length - 1}
          onClick={() => go(index + 1)}
        >
          后一天
        </Word>
      </div>
      {day.playCount > 0 && <DaySongs day={day} />}
    </section>
  );
}

/** 那天放了哪些歌。听歌日志只留两周、每天最后二十几次，记不全的说清楚 */
function DaySongs({ day: { date, playCount } }: { day: RingDay }) {
  const eventsByDate = useListeningJournalStore((state) => state.eventsByDate);
  const songs = usePlaylistStore((state) => state.songs);
  const { rows, gone, kept } = useMemo(() => {
    const events = Object.values(eventsByDate)
      .flat()
      .filter((event) => localDay(new Date(event.playedAt)) === date);
    const all = buildJournalSongRows([...new Set(events.map((e) => e.songId))], songs, events);
    const known = all.filter((row) => !row.missing).sort((a, b) => b.playCount - a.playCount);
    return { rows: known, gone: all.length - known.length, kept: events.length };
  }, [eventsByDate, songs, date]);

  if (kept === 0) {
    return <p className="mt-4 text-soft">放了哪些歌只记最近两周，这天的看不到了。</p>;
  }
  return (
    <div className="mt-4">
      {kept < playCount && <p className="pb-2 text-soft">只记着最后 {kept} 次放的</p>}
      {rows.map((row) => (
        <SongRow
          key={row.id}
          song={songs.find((song) => song.id === row.id)}
          cover={songs.find((song) => song.id === row.id)?.cover}
          title={row.title}
          note={formatArtist(row.artist)}
          meta={`${row.playCount} 次`}
        />
      ))}
      {gone > 0 && <p className={`${sheetStyles.note} py-3`}>还有 {gone} 首已经不在曲库里</p>}
    </div>
  );
}
