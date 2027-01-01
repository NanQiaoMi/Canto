"use client";

import React from "react";
import { ListeningRings, RingMarks } from "@/components/stats/ListeningRings";
import { Word, formatArtist } from "@/components/paper/SideSheet";
import type { DiscPicture } from "@/components/social/PaperPosters";
import { useAreaNames } from "@/lib/emotion/areaNames";
import { songMenuProps } from "@/lib/songMenu/songMenu";
import {
  REPORT_SPANS,
  dayText,
  hourText,
  listenedText,
  timeText,
  type ListeningReport,
  type ReportSong,
} from "@/lib/stats/report";
import { RINGS_SIZE, buildRings } from "@/lib/stats/rings";
import type { Song } from "@/types/song";
import styles from "./ReportPages.module.css";

export interface ReportWriting {
  archetype: string;
  motto: string;
  genre: string;
  description: string;
}

interface PageProps {
  report: ListeningReport;
}

/** 大字按长度缩小，一行放得下；汉字算一个字宽，字母算半个多 */
const widthOf = (text: string) =>
  [...text].reduce((total, char) => total + (char.charCodeAt(0) > 0x2e7f ? 1 : 0.6), 0);
const fitLine = (text: string, wish: number, room = 84) =>
  Math.min(wish, room / Math.max(1, widthOf(text)));
const spanName = (report: ListeningReport) => REPORT_SPANS.find(([id]) => id === report.span)![1];

/** 封面上那张：放得最多的歌刻成的唱片。没刻出来就是一个空圈 */
function ReportDisc({ disc, className }: { disc: DiscPicture | null; className: string }) {
  return disc ? (
    <img src={disc.picture} alt="" draggable={false} className={`${styles.disc} ${className}`} />
  ) : (
    <div className={`${styles.disc} ${styles.blank} ${className}`} />
  );
}

export function CoverPage({ report, disc }: PageProps & { disc: DiscPicture | null }) {
  return (
    <div className={`${styles.page} ${styles.field} ${styles.cover}`}>
      <p className={styles.coverTitle}>
        听歌
        <br />
        报告
      </p>
      <p className={styles.coverNote}>
        <b>{spanName(report)}</b>
        <br />
        {report.range}
      </p>
      <ReportDisc disc={disc} className={styles.coverDisc} />
    </div>
  );
}

/** 一共听了多少，下面一根线是一天 */
export function TotalPage({ report }: PageProps) {
  const { plays, seconds, songCount, artistCount, isMin, days, busiest, streak } = report;
  const records = Math.floor(seconds / 2400);
  const most = Math.max(...days.map((day) => day.listenTime), 1);
  const time = timeText(seconds);
  return (
    <div className={styles.page}>
      <h3 className={styles.heading}>一共听了</h3>
      <p className={styles.huge} style={{ fontSize: `${fitLine(time, 19)}cqw` }}>
        {time}
      </p>
      <p className={styles.lead}>
        放了 {plays} 次{songCount > 0 && `，${isMin ? "至少 " : ""}${songCount} 首歌`}
        {artistCount > 0 && `，${artistCount} 位歌手`}。
        {records >= 1 && `这些时间够放完 ${records} 张 40 分钟的唱片。`}
      </p>
      {days.length > 1 && (
        <div className={styles.strip} aria-hidden="true">
          {days.map((day) => (
            <i
              key={day.date}
              data-most={day.date === busiest?.date || undefined}
              style={{ height: day.playCount ? `${4 + (day.listenTime / most) * 96}%` : 0 }}
            />
          ))}
        </div>
      )}
      <p className={styles.note}>
        {days.length > 1 && `一根线是一天，左边是 ${dayText(days[0].date)}。`}
        {busiest && `听得最多的是 ${dayText(busiest.date)}，${timeText(busiest.listenTime)}。`}
        {streak && streak.best > 1 && `到现在最长连着听了 ${streak.best} 天。`}
      </p>
    </div>
  );
}

export function TopSongPage({
  report,
  disc,
  onPlay,
}: PageProps & { disc: DiscPicture | null; onPlay?: () => void }) {
  const { song, plays } = report.songs[0];
  return (
    <div className={`${styles.page} ${styles.field}`}>
      <h3 className={styles.heading}>放得最多的一首</h3>
      <ReportDisc disc={disc} className={styles.topDisc} />
      <p className={styles.songName} style={{ fontSize: `${fitLine(song.title, 13, 160)}cqw` }}>
        {song.title}
      </p>
      <p className={styles.text}>{formatArtist(song.artist)}</p>
      <p className={styles.text}>
        放了 {plays} 次。从开始记到现在，一共{listenedText(report.topSeconds)}。
      </p>
      {onPlay && (
        <p className={styles.acts}>
          <Word onClick={onPlay}>放这首</Word>
        </p>
      )}
    </div>
  );
}

/** 像唱片背面的曲目表，色条是放的次数 */
export function SongsPage({
  report,
  resolve,
  onPlay,
  onPlayAll,
  onKeep,
}: PageProps & {
  resolve?: (item: ReportSong) => Song | null;
  onPlay?: (song: Song) => void;
  onPlayAll?: () => void;
  onKeep?: () => void;
}) {
  const { songs } = report;
  return (
    <div className={styles.page}>
      <h3 className={styles.heading}>放得最多的 {songs.length} 首</h3>
      <ol className={styles.songs}>
        {songs.map((item, index) => {
          const song = resolve?.(item) ?? null;
          const line = (
            <>
              <span className={styles.songNumber}>{index + 1}</span>
              <span className={styles.songText}>
                <b>{item.song.title}</b> <span>{formatArtist(item.song.artist)}</span>
              </span>
              <span className={styles.songPlays}>{item.plays} 次</span>
            </>
          );
          return (
            <li key={item.song.id} {...(song && songMenuProps(song))}>
              <i style={{ width: `${(item.plays / songs[0].plays) * 100}%` }} />
              {song && onPlay ? (
                <button type="button" title={`放「${song.title}」`} onClick={() => onPlay(song)}>
                  {line}
                </button>
              ) : (
                <div>{line}</div>
              )}
            </li>
          );
        })}
      </ol>
      {onPlayAll && (
        <p className={styles.acts}>
          <Word onClick={onPlayAll}>从头放</Word>
          <Word onClick={onKeep}>存成歌单</Word>
        </p>
      )}
    </div>
  );
}

/** 名字的大小就是放的次数 */
export function ArtistsPage({ report }: PageProps) {
  const { artists } = report;
  const most = artists[0].plays;
  const wished = artists.map(({ name, plays }) => fitLine(name, 5 + 17 * (plays / most)));
  // 一页放不下就一起缩
  const shrink = Math.min(1, 84 / (wished.reduce((total, size) => total + size * 1.12, 0) || 1));
  return (
    <div className={styles.page}>
      <h3 className={styles.heading}>放得最多的歌手</h3>
      <ul className={styles.artists}>
        {artists.map(({ name, plays }, index) => (
          <li key={name} style={{ fontSize: `${wished[index] * shrink}cqw` }}>
            {name}
            <span className="sr-only">，放了 {plays} 次</span>
          </li>
        ))}
      </ul>
      <p className={styles.note}>
        字越大放得越多。{artists[0].name}放了 {most} 次。
      </p>
    </div>
  );
}

const DIAL = 400;
const HUB = 66;
const REACH = 100;
/** 一个钟头画几根线 */
const STROKES = 7;

/** 一圈 24 个钟头，线越长那个钟头放得越多 */
export function HoursPage({ report }: PageProps) {
  const hours = report.hours!;
  const { peakHour } = report;
  const most = hours[peakHour];
  const spoke = (angle: number, from: number, to: number) => {
    const turn = (angle * Math.PI) / 180;
    const [x, y] = [Math.sin(turn), -Math.cos(turn)];
    const at = (r: number) => `${(DIAL / 2 + x * r).toFixed(2)} ${(DIAL / 2 + y * r).toFixed(2)}`;
    return `M${at(from)}L${at(to)}`;
  };
  const strokesOf = (hour: number) =>
    Array.from({ length: STROKES }, (_, i) =>
      spoke(
        (hour + (i + 1) / (STROKES + 1)) * 15,
        HUB,
        HUB + 3 + (hours[hour] / most) * (REACH - 3)
      )
    ).join("");
  return (
    <div className={styles.page}>
      <h3 className={styles.heading}>最常在{hourText(peakHour)}听歌</h3>
      <svg viewBox={`0 0 ${DIAL} ${DIAL}`} className={styles.dial} fill="none" aria-hidden="true">
        <path
          d={`${spoke(peakHour * 15, 0, HUB + REACH + 8)}${spoke((peakHour + 1) * 15, HUB + REACH + 8, 0).replace("M", "L")}Z`}
          className="fill-field"
        />
        <circle cx={DIAL / 2} cy={DIAL / 2} r={HUB - 4} className="fill-sheet stroke-ink/30" />
        {hours.map((count, hour) => (
          <path
            key={hour}
            d={count > 0 ? strokesOf(hour) : spoke((hour + 0.5) * 15, HUB, HUB + 3)}
            className={
              hour === peakHour ? "stroke-field-on" : count > 0 ? "stroke-ink" : "stroke-ink/30"
            }
            strokeWidth={1.3}
          />
        ))}
        {[0, 6, 12, 18].map((hour) => {
          const turn = (hour * 15 * Math.PI) / 180;
          return (
            <text
              key={hour}
              x={DIAL / 2 + Math.sin(turn) * (REACH + HUB + 20)}
              y={DIAL / 2 - Math.cos(turn) * (REACH + HUB + 20) + 6}
              textAnchor="middle"
              fontSize={17}
              fontWeight={700}
              className="fill-ink"
            >
              {hour}
            </text>
          );
        })}
      </svg>
      <p className={styles.note}>
        一圈是一天的 24 个钟头，线越长放得越多。{hourText(peakHour)}放过 {most} 次。
        {report.span !== "all" && "几点听歌没有分周和月记，这一页是从开始到现在的。"}
      </p>
    </div>
  );
}

/** still 是印在图上的，不能点 */
export function RingsPage({ report, still }: PageProps & { still?: boolean }) {
  const days = report.days.slice(-30);
  return (
    <div className={`${styles.page} ${styles.scrolls}`}>
      <h3 className={styles.heading}>年轮</h3>
      {still ? (
        <>
          <svg viewBox={`0 0 ${RINGS_SIZE} ${RINGS_SIZE}`} className={styles.dial} fill="none">
            <RingMarks rings={buildRings(days)} />
            <circle cx={RINGS_SIZE / 2} cy={RINGS_SIZE / 2} r={54} className="fill-field" />
            <circle cx={RINGS_SIZE / 2} cy={RINGS_SIZE / 2} r={3} className="fill-field-on" />
          </svg>
          <p className={styles.note}>
            一圈是一天，最外面是今天，一共 {days.length} 天。线越密，听得越多。
          </p>
        </>
      ) : (
        <ListeningRings />
      )}
    </div>
  );
}

/** 情绪矩阵的九片，横线越密放得越多 */
export function MoodPage({ report }: PageProps) {
  const nameOf = useAreaNames();
  const moods = report.moods!;
  const most = Math.max(...moods.map((mood) => mood.plays), 1);
  const top = moods.find((mood) => mood.plays === most)!;
  return (
    <div className={styles.page}>
      <h3 className={styles.heading}>最常听「{nameOf(top.area)}」的歌</h3>
      <div className={styles.moods}>
        {moods.map(({ area, plays }) => {
          const lines = plays > 0 ? Math.max(1, Math.round((plays / most) * 16)) : 0;
          return (
            <div key={area.id} data-most={plays === most || undefined}>
              <svg viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden="true">
                {Array.from({ length: lines }, (_, i) => (
                  <path
                    key={i}
                    d={`M0 ${((i + 0.5) * 60) / lines}H100`}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </svg>
              <b>{nameOf(area)}</b>
              <span>{plays} 次</span>
            </div>
          );
        })}
      </div>
      <p className={styles.note}>
        越往上越有劲，越往右越明亮。按情绪矩阵里的位置算，有位置的是 {report.moodSongs} 首。
      </p>
    </div>
  );
}

export function WritingText({ writing }: { writing: ReportWriting }) {
  return (
    <>
      <p className={styles.text}>你像是</p>
      <p
        className={styles.songName}
        style={{ fontSize: `${fitLine(writing.archetype, 15, 150)}cqw` }}
      >
        {writing.archetype}
      </p>
      <p className={styles.motto}>{writing.motto}</p>
      <p className={styles.text}>{writing.description}</p>
      <p className={styles.text}>
        <b>偏爱</b> {writing.genre}
      </p>
    </>
  );
}

export function WritingPage({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${styles.page} ${styles.scrolls}`}>
      <h3 className={styles.heading}>AI 写的一段</h3>
      {children}
    </div>
  );
}

export function EndPage({ madeOn }: { madeOn: string }) {
  return (
    <div className={`${styles.page} ${styles.field}`}>
      <h3 className={styles.heading}>这些数怎么来的</h3>
      <ul className={styles.rules}>
        <li>一首歌听满 5 秒，算放了一次。</li>
        <li>每首歌放了几次，只留最近放过的 150 首。</li>
        <li>每天听了多久，只留有听歌的最近 90 天。</li>
        <li>没有记录的事不写，也不猜。</li>
        <li>记录都存在这个浏览器里。</li>
      </ul>
      <p className={styles.sign}>
        <b>CANTO</b>
        <span>{madeOn}</span>
      </p>
    </div>
  );
}
