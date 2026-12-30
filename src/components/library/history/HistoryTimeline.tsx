"use client";

import React, { useDeferredValue, useMemo, useRef, useState } from "react";
import { AskFirst } from "@/components/paper/AskFirst";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { SongRow, Word, formatArtist, sheetStyles } from "@/components/paper/SideSheet";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import {
  buildStretches,
  buildTimeline,
  clockText,
  dayName,
  gapText,
  partOfDay,
  type Stretch,
  type TimelinePlay,
} from "@/lib/history/dayTimeline";
import { listenedText } from "@/lib/stats/report";
import { clearPlayRecords } from "@/store/actions/historyActions";
import { createPlaylistOf } from "@/store/actions/songMenuActions";
import { useAudioStore } from "@/store/audioStore";
import { useListeningJournalStore } from "@/store/listeningJournalStore";
import { useQueueStore } from "@/store/queueStore";
import { useUIStore } from "@/store/uiStore";
import type { Song } from "@/types/song";
import { formatTime } from "@/utils/formatTime";
import { DayStrip } from "./DayStrip";
import styles from "./History.module.css";
import { useRecordedSongs } from "./useRecordedSongs";

/** 日志一天最多留这么多次 */
const PLAYS_KEPT = 26;
const MAX_FOUND = 100;

/** 听到哪了：全长不知道就只说听了多久 */
function heardText({ seconds }: TimelinePlay, length: number): string {
  if (seconds === null) return "";
  if (length > 0 && seconds >= length * 0.9) return "听完了";
  return `听了 ${formatTime(seconds)}`;
}

/** 一天一条时间线：几点到几点听了什么，断开的地方留白 */
export function HistoryTimeline() {
  const recent = useQueueStore((state) => state.history);
  const addToQueue = useQueueStore((state) => state.addToQueue);
  const eventsByDate = useListeningJournalStore((state) => state.eventsByDate);
  const playSong = useAudioStore((state) => state.playSong);
  const playQueue = useAudioStore((state) => state.playQueue);
  const showToast = useUIStore((state) => state.showToast);
  const findSong = useRecordedSongs();
  const [chosenDate, setChosenDate] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [pointed, setPointed] = useState<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const wanted = useDeferredValue(query.trim().toLowerCase());

  const { days, untimed } = useMemo(
    () => buildTimeline(eventsByDate, recent),
    [eventsByDate, recent]
  );
  const dates = useMemo(() => Object.keys(days).sort(), [days]);
  const date = chosenDate && days[chosenDate] ? chosenDate : dates.at(-1);
  const plays = useMemo(() => (date ? days[date] : []), [date, days]);
  const stretches = useMemo(() => buildStretches(plays), [plays]);
  const found = useMemo(() => {
    if (!wanted) return [];
    return dates
      .toReversed()
      .flatMap((day) => days[day].toReversed().map((play) => ({ day, play })))
      .filter(({ play }) => {
        const song = findSong(play.songId)?.song;
        return (
          song &&
          `${song.title}\n${song.artist}\n${song.album ?? ""}`.toLowerCase().includes(wanted)
        );
      });
  }, [wanted, dates, days, findSong]);

  const lengthOf = (id: string) => findSong(id)?.song.duration ?? 0;

  const play = (id: string) => {
    const item = findSong(id);
    if (item?.isPlayable) playSong(item.song);
    else showToast("这首歌的文件找不到了，要重新导入", "warning");
  };
  /** 同一首放了几遍，只算一首 */
  const playableOf = (ids: readonly string[]): Song[] =>
    [...new Set(ids)].flatMap((id) => {
      const item = findSong(id);
      return item?.isPlayable ? [item.song] : [];
    });
  const replay = (stretch: Stretch) => {
    const songs = playableOf(stretch.plays.map(({ songId }) => songId));
    if (songs.length > 0) playQueue(songs, 0);
    else showToast("这一段的歌都找不到文件了，要重新导入", "warning");
  };
  const keep = (stretch: Stretch) => {
    const songs = playableOf(stretch.plays.map(({ songId }) => songId));
    if (songs.length === 0) {
      showToast("这一段的歌都找不到文件了，存不成歌单", "warning");
      return;
    }
    const day = dayName(date!).split(" ")[0];
    const title = `${day}${partOfDay(stretch.start)}听的`;
    if (!createPlaylistOf(title, songs, `存成了歌单「${title}」，${songs.length} 首`)) {
      showToast("没存成，浏览器的空间可能满了", "error");
    }
  };
  const goTo = (index: number) =>
    listRef.current
      ?.querySelector(`[data-stretch="${index}"]`)
      ?.scrollIntoView({ block: "start", behavior: "smooth" });

  const renderPlay = (item: TimelinePlay, when: string, key: string) => {
    const known = findSong(item.songId);
    return (
      <SongRow
        key={key}
        song={known?.isPlayable ? known.song : undefined}
        number={<span className={styles.when}>{when}</span>}
        title={known?.song.title ?? "找不到这首歌了"}
        note={[
          known ? formatArtist(known.song.artist) : "已经不在曲库里",
          heardText(item, known?.song.duration ?? 0),
        ]
          .filter(Boolean)
          .join("，")}
        cover={known?.song.cover}
        tools={known?.isPlayable && <Word onClick={() => addToQueue(known.song)}>加到接着放</Word>}
        onClick={known ? () => play(item.songId) : undefined}
      />
    );
  };

  if (!date && untimed.length === 0) {
    return <EmptyNote art="rings" title="还没有放过歌" hint="放一首歌，这里就会记下来。" />;
  }

  const at = date ? dates.indexOf(date) : -1;
  const total = stretches.reduce((sum, { seconds }) => sum + seconds, 0);
  const move = (step: number) => {
    setChosenDate(dates[at + step]);
    setPointed(null);
    listRef.current?.scrollTo?.({ top: 0 });
  };

  return (
    <>
      {date && (
        <section aria-label={dayName(date)} className={sheetStyles.scene}>
          <div className={styles.day}>
            <div className={styles.dayWords}>
              <b className={sheetStyles.big}>{dayName(date)}</b>
              <span>
                放了 {plays.length} 次{total > 0 && `，${listenedText(total)}`}
                {plays.length >= PLAYS_KEPT && `。一天只留最后 ${PLAYS_KEPT} 次，更早的没记住`}
              </span>
            </div>
            <div className={sheetStyles.acts}>
              <Word disabled={at <= 0} onClick={() => move(-1)}>
                前一天
              </Word>
              <Word disabled={at >= dates.length - 1} onClick={() => move(1)}>
                后一天
              </Word>
            </div>
          </div>
          <DayStrip
            stretches={stretches}
            lengthOf={lengthOf}
            pointed={pointed}
            onPoint={setPointed}
            onPick={goTo}
          />
        </section>
      )}
      <div className={styles.find}>
        <input
          type="search"
          aria-label="搜听过的歌"
          placeholder="搜哪天听过，歌名或歌手"
          value={query}
          data-takes-escape={query ? "" : undefined}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Escape" || !query) return;
            // 先清掉搜的字，再按一次才关面板
            event.preventDefault();
            event.stopPropagation();
            setQuery("");
          }}
          className={sheetStyles.field}
        />
        {dates.length > 1 && (
          <select
            aria-label="看哪一天"
            value={date}
            onChange={(event) => {
              setQuery("");
              setChosenDate(event.target.value);
            }}
            className={`${sheetStyles.box} !w-auto`}
          >
            {dates.toReversed().map((day) => (
              <option key={day} value={day}>
                {dayName(day)}
              </option>
            ))}
          </select>
        )}
      </div>

      <div ref={listRef} className={`${sheetStyles.body} custom-scrollbar pb-6`}>
        {wanted ? (
          <>
            {found.slice(0, MAX_FOUND).map(({ day, play: item }, index) => (
              <React.Fragment key={item.at}>
                {found[index - 1]?.day !== day && (
                  <h3 className={sheetStyles.group}>{dayName(day)}</h3>
                )}
                {renderPlay(item, clockText(item.at), String(item.at))}
              </React.Fragment>
            ))}
            {found.length === 0 && (
              <EmptyNote
                art="lens"
                title="没有听过"
                hint={`留着的记录里没有「${query.trim()}」，换个字试试。`}
              />
            )}
            {found.length > MAX_FOUND && (
              <p className="py-4 text-soft">
                只列最近的 {MAX_FOUND} 次，一共 {found.length} 次。
              </p>
            )}
          </>
        ) : (
          <>
            {stretches
              .map((stretch, index) => ({ stretch, index }))
              .toReversed()
              .map(({ stretch, index }) => {
                const later = stretches[index + 1];
                const gap = later ? later.start - stretch.end : 0;
                return (
                  <React.Fragment key={stretch.start}>
                    {later && (
                      <p
                        className={styles.gap}
                        style={{ height: 30 + Math.min(110, Math.sqrt(gap / 3_600_000) * 44) }}
                      >
                        {gapText(gap)}
                      </p>
                    )}
                    <section
                      data-stretch={index}
                      data-pointed={pointed === index || undefined}
                      className={styles.stretch}
                      onPointerEnter={() => setPointed(index)}
                      onPointerLeave={() => setPointed(null)}
                    >
                      <div className={styles.head}>
                        <h3>
                          {partOfDay(stretch.start)} {clockText(stretch.start)}
                          {clockText(stretch.end) !== clockText(stretch.start) &&
                            ` 到 ${clockText(stretch.end)}`}
                        </h3>
                        <div className={sheetStyles.acts}>
                          <Word onClick={() => replay(stretch)}>再放一遍</Word>
                          <Word onClick={() => keep(stretch)}>存成歌单</Word>
                        </div>
                      </div>
                      {stretch.plays.length > 1 && (
                        <div className={styles.covers} aria-hidden="true">
                          {stretch.plays.map((item) => (
                            <button
                              key={item.at}
                              type="button"
                              tabIndex={-1}
                              title={`${clockText(item.at)} ${findSong(item.songId)?.song.title ?? ""}`}
                              style={{ flexGrow: Math.max(30, item.seconds ?? 30) }}
                              onClick={() => play(item.songId)}
                            >
                              <CoverImage
                                src={findSong(item.songId)?.song.cover}
                                alt=""
                                size="md"
                                sizes="120px"
                                className="object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      )}
                      {stretch.plays
                        .toReversed()
                        .map((item) => renderPlay(item, clockText(item.at), String(item.at)))}
                    </section>
                  </React.Fragment>
                );
              })}
            {untimed.length > 0 && (
              <section>
                <h3 className={sheetStyles.group}>没记下时间的</h3>
                {untimed.map((id) => renderPlay({ songId: id, at: 0, seconds: null }, "", id))}
              </section>
            )}
          </>
        )}
        {!wanted && (
          <div className="mt-8">
            <AskFirst
              label="清空"
              question="几点放了什么会全部删掉，听歌报告里的日历也会变空。听歌时长、排行和成就都留着。"
              yes="清空"
              onYes={() => {
                clearPlayRecords();
                setChosenDate(null);
              }}
            />
          </div>
        )}
      </div>
    </>
  );
}
