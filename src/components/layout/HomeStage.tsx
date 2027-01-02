"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatArtist } from "@/lib/library/artistName";
import Link from "next/link";
import { EngravedDisc } from "@/components/paper/EngravedDisc";
import { PaperProgress } from "@/components/paper/PaperProgress";
import { Transport } from "@/components/paper/PlayBar";
import { fitTitle } from "@/components/paper/fitTitle";
import { PaperIcon } from "@/components/paper/icons";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { useDayNight } from "@/hooks/useDayNight";
import { useIsTouch } from "@/hooks/useIsTouch";
import { hasCover, useKnownCovers, useMissingCovers } from "@/hooks/useMissingCovers";
import { useShownSong } from "@/hooks/useShownSong";
import { useHydrationStatus } from "@/lib/hydrationStatus";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useQueueStore } from "@/store/queueStore";
import { useUIStore } from "@/store/uiStore";
import { useUiShellStore } from "@/store/uiShellStore";
import type { Song } from "@/types/song";
import { EmptyArt } from "@/components/paper/EmptyArt";
import styles from "./HomeStage.module.css";

const NEXT_COUNT = 4;
const PHONE_WIDTH = 760;
/** 歌名底边离粗横线的距离，和 module.css 里 .title 的 inset 一致 */
const TITLE_GAP = 16;

/** 上下排时，唱片底边到歌名底边之间有多高 */
function roomUnderDisc(title: HTMLElement): number {
  const hero = title.offsetParent as HTMLElement | null;
  const disc = hero?.parentElement?.querySelector<HTMLElement>('[data-fly="disc"]');
  if (!hero || !disc) return 0;
  return hero.offsetTop - TITLE_GAP - disc.offsetTop - disc.offsetHeight;
}

/** 「接着放」有歌就用它，没有就用曲库 */
function useHomeSongs(): Song[] {
  const queue = useQueueStore((state) => state.queue);
  const songs = usePlaylistStore((state) => state.songs);
  return useKnownCovers(queue.length > 0 ? queue : songs);
}

/** 左下角一行小字：日期时间，和切换白天 / 夜间 */
function ClockLine() {
  const { isNight, toggle } = useDayNight();
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const date = new Date();
      setNow(date);
      // 对齐到下一个整分钟，不必每秒醒一次
      timer = setTimeout(tick, 60_000 - (date.getTime() % 60_000) + 50);
    };
    tick();
    return () => clearTimeout(timer);
  }, []);

  return (
    <div data-fly="home-clock" className={styles.clock}>
      <time className="tabular-nums">
        {now?.toLocaleString("zh-CN", {
          month: "long",
          day: "numeric",
          weekday: "long",
          hour: "2-digit",
          minute: "2-digit",
        })}
      </time>
      <button type="button" onClick={toggle} className="word-line">
        {isNight ? "切到白天" : "切到夜间"}
      </button>
    </div>
  );
}

function Title({ text }: { text: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const { innerWidth: width, innerHeight: height } = window;
      const isPhone = width < PHONE_WIDTH;
      const isStacked = isPhone || height > width;
      fitTitle(el, {
        max: Math.min(width * (isPhone ? 0.16 : 0.105), 168),
        room: isStacked ? Math.min(136, roomUnderDisc(el)) : height * 0.45 - 100,
      });
    };
    fit();
    // 字体到位后字宽会变，再量一次；早就到位的不用，每量一次整页都要重排
    let alive = true;
    if (document.fonts?.status === "loading") {
      void document.fonts.ready.then(() => alive && fit());
    }
    window.addEventListener("resize", fit);
    return () => {
      alive = false;
      window.removeEventListener("resize", fit);
    };
  }, [text]);
  return (
    <h1 ref={ref} data-fly="title" className={styles.title}>
      {text}
    </h1>
  );
}

/** 首页：与开屏同一套构图。徽标的位置是这首歌的唱片，字标的位置是歌名，粗横线是进度条。 */
export function HomeStage() {
  const songs = useHomeSongs();
  const isHydrated = useHydrationStatus() === "ready";
  const isTouch = useIsTouch();
  const currentSong = usePlayerStore((state) => state.currentSong);
  const loopMode = usePlayerStore((state) => state.loopMode);
  const shownSong = useShownSong();
  const queueIndex = useQueueStore((state) => state.currentIndex);
  const hasQueue = useQueueStore((state) => state.queue.length > 0);
  const playQueue = useAudioStore((state) => state.playQueue);
  const setCurrentView = useUiShellStore((state) => state.setCurrentView);
  const showToast = useUIStore((state) => state.showToast);

  // 还没放过歌时，先把列表第一首摆出来等人按播放
  const isIdle = currentSong === null;
  const song = isIdle ? songs[0] : (shownSong ?? currentSong);
  const cover = hasCover(song?.cover)
    ? song.cover
    : songs.find((item) => item.id === song?.id)?.cover;

  const following = useMemo(() => {
    if (!song) return [];
    const found =
      songs[queueIndex]?.id === song.id ? queueIndex : songs.findIndex((s) => s.id === song.id);
    const rest = songs.map((item, index) => ({ item, index }));
    const after = rest.slice(found + 1);
    // 顺序播放放到最后就停，不把开头的歌算作“接着放”
    return loopMode === "none" && hasQueue
      ? after
      : [...after, ...rest.slice(0, Math.max(found, 0))];
  }, [song, songs, queueIndex, loopMode, hasQueue]);

  const [offset, setOffset] = useState(0);
  const songId = song?.id;
  const [offsetFor, setOffsetFor] = useState(songId);
  if (offsetFor !== songId) {
    setOffsetFor(songId);
    setOffset(0);
  }
  const start = Math.min(offset, Math.max(0, following.length - NEXT_COUNT));
  const next = useMemo(() => following.slice(start, start + NEXT_COUNT), [following, start]);
  useMissingCovers(
    useMemo(() => (song ? [song, ...next.map(({ item }) => item)] : []), [song, next])
  );

  const play = useCallback(
    (index: number) => {
      const target = songs[index];
      if (!target.audioUrl && target.id.startsWith("demo")) {
        showToast("这首是示例，没有声音。去曲库导入自己的歌", "warning");
        return;
      }
      playQueue(songs, index);
    },
    [songs, playQueue, showToast]
  );

  // 已有当前歌曲时空格由全局快捷键处理；还没有时，空格就是放眼前这首
  const canStart = isIdle && songs.length > 0;
  useEffect(() => {
    if (!canStart) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== " " || /INPUT|TEXTAREA|BUTTON/.test(document.activeElement?.tagName ?? ""))
        return;
      event.preventDefault();
      play(0);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canStart, play]);

  const wheelAt = useRef(0);
  const handleWheel = (event: React.WheelEvent) => {
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (Math.abs(delta) < 12 || event.timeStamp - wheelAt.current < 80) return;
    wheelAt.current = event.timeStamp;
    const last = Math.max(0, following.length - NEXT_COUNT);
    setOffset(Math.max(0, Math.min(last, start + Math.sign(delta))));
  };

  if (!song) {
    if (!isHydrated) return <div data-canto-home="pending" className={styles.home} />;
    return (
      <div data-canto-home className={styles.home}>
        <div data-fly="field" className={styles.band} aria-hidden="true" />
        <div data-fly="disc" className={`${styles.disc} ${styles.emptyDisc}`} aria-hidden="true">
          <EmptyArt kind="record" className={styles.fill} />
        </div>
        <div data-fly="home-side" className={styles.hero}>
          <Title text="曲库是空的" />
          <div data-canto-home-rule className={styles.rule} />
          <div className={styles.row}>
            <p className={styles.hint}>
              {isTouch ? "选几首自己的歌进曲库就能听" : "把电脑里的音乐文件或文件夹拖进曲库就能听"}
            </p>
            <Link href="/data-manager" className={styles.import}>
              导入音乐
            </Link>
          </div>
        </div>
        <ClockLine />
      </div>
    );
  }

  const nextLabel = !hasQueue
    ? "曲库里的歌"
    : loopMode === "shuffle" || loopMode === "single"
      ? "列表里的歌"
      : "接着放";

  return (
    <div data-canto-home className={styles.home} onWheel={handleWheel}>
      <div data-fly="field" className={styles.band} aria-hidden="true" />
      <button
        type="button"
        onClick={() => (isIdle ? play(0) : setCurrentView("player"))}
        aria-label={isIdle ? "播放" : "打开播放页"}
        title={isIdle ? "播放" : "打开播放页"}
        data-fly="disc"
        className={styles.disc}
      >
        <EngravedDisc song={{ ...song, cover }} stage className={styles.fill} />
      </button>

      <div data-fly="home-side" className={styles.hero}>
        <Title text={song.title} />
        {/* data-canto-home-rule：开屏字标下的细线在这里变成进度条 */}
        <div data-canto-home-rule>
          <PaperProgress className={styles.progress} />
        </div>
        <div className={styles.by}>
          <span data-fly="cover" className={styles.cover}>
            <CoverImage
              src={cover}
              alt={song.title}
              sizes="64px"
              priority
              className="object-cover"
            />
          </span>
          <p className={styles.who}>{formatArtist(song.artist)}</p>
        </div>
        <div className={styles.row}>
          {isIdle ? (
            <button
              type="button"
              aria-label="播放"
              onClick={() => play(0)}
              className={styles.start}
            >
              <PaperIcon name="play" />
            </button>
          ) : (
            <>
              <Transport size={60} />
              <button
                type="button"
                onClick={() => setCurrentView("player")}
                className={styles.lyrics}
              >
                看歌词
              </button>
            </>
          )}
        </div>
      </div>

      {next.length > 0 && (
        <section data-fly="home-next" className={styles.next} aria-label={nextLabel}>
          <h2>{nextLabel}</h2>
          <div className={styles.covers}>
            {next.map(({ item, index }) => (
              <button
                key={`${item.id}-${index}`}
                type="button"
                title={`${item.title}，${formatArtist(item.artist)}`}
                onClick={() => play(index)}
              >
                <EngravedDisc song={item} />
                {item.title}
              </button>
            ))}
          </div>
        </section>
      )}
      <ClockLine />
    </div>
  );
}
