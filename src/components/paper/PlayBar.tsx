"use client";

import React from "react";
import { formatArtist } from "@/lib/library/artistName";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useRouteTravel } from "@/hooks/useRouteTravel";
import { usePanelStore } from "@/store/panelStore";
import { usePlayerStore } from "@/store/playerStore";
import { useSleepTimerStore } from "@/store/sleepTimerStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { useFavoritesStore } from "@/store/favoritesStore";
import { useLoopMode } from "@/hooks/useLoopMode";
import { useABLoopStore } from "@/store/abLoopStore";
import { useSlow } from "@/hooks/useSlow";
import { usePlaybackControls } from "@/hooks/usePlaybackControls";
import { FloatingSpeedControl } from "@/components/player/floating/FloatingSpeedControl";
import { HeartMark } from "./HeartMark";
import { PaperIcon } from "./icons";
import { PaperProgress, PaperTime } from "./PaperProgress";
import styles from "./PlayBar.module.css";

const DEFAULT_COVER_SRC = "/default-cover.svg";

/** 上一首 / 播放 / 下一首，首页与播放条共用 */
export function Transport({ size = 48 }: { size?: number }) {
  const { isPlaying, isSkipDisabled, toggle, skip } = usePlaybackControls();
  return (
    <div className={styles.transport}>
      <button
        type="button"
        aria-label="上一首"
        title="上一首"
        disabled={isSkipDisabled}
        onClick={() => skip("previous")}
      >
        <PaperIcon name="prev" />
      </button>
      <button
        type="button"
        aria-label={isPlaying ? "暂停" : "播放"}
        title={isPlaying ? "暂停" : "播放"}
        onClick={toggle}
        className={styles.play}
        style={{ width: size, height: size }}
      >
        <PaperIcon name={isPlaying ? "pause" : "play"} />
      </button>
      <button
        type="button"
        aria-label="下一首"
        title="下一首"
        disabled={isSkipDisabled}
        onClick={() => skip("next")}
      >
        <PaperIcon name="next" />
      </button>
    </div>
  );
}

function Volume() {
  const volume = usePlayerStore((state) => state.volume);
  const isMuted = usePlayerStore((state) => state.isMuted);
  const setVolume = usePlayerStore((state) => state.setVolume);
  const toggleMute = usePlayerStore((state) => state.toggleMute);
  const level = isMuted ? 0 : volume;
  return (
    <div className={styles.volume}>
      <button
        type="button"
        onClick={toggleMute}
        aria-label={isMuted ? "取消静音" : "静音"}
        title={isMuted ? "取消静音" : "静音"}
      >
        <PaperIcon name={isMuted ? "muted" : "volume"} />
      </button>
      <input
        type="range"
        aria-label="音量"
        min={0}
        max={1}
        step={0.01}
        value={level}
        onChange={(event) => {
          if (isMuted) toggleMute();
          setVolume(Number(event.currentTarget.value));
        }}
        style={{ "--level": `${level * 100}%` } as React.CSSProperties}
      />
    </div>
  );
}

/** 睡眠定时开着时，还剩几分钟；点一下去改。每分钟才重画一次 */
function SleepLeft() {
  const minutes = useSleepTimerStore((state) =>
    state.isActive ? Math.ceil(state.remainingSeconds / 60) : null
  );
  const openPanel = usePanelStore((state) => state.openPanel);
  if (minutes === null) return null;
  return (
    <button
      type="button"
      aria-label={`睡眠定时还剩 ${minutes} 分钟，点击修改`}
      title="睡眠定时"
      onClick={() => openPanel("sleepTimer")}
      className={`word-line ${styles.sleep}`}
    >
      <span>还剩 </span>
      {minutes} 分钟
    </button>
  );
}

/** 贴底播放条：最上面一条粗进度线，左歌曲、中控制、右音量与列表。 */
export function PlayBar() {
  const { currentSong, queueLength, isLoading, errorMessage } = usePlaybackControls();
  const openPanel = usePanelStore((state) => state.openPanel);
  const setCurrentView = useUiShellStore((state) => state.setCurrentView);
  const isFavorite = useFavoritesStore((state) =>
    currentSong ? state.isFavorite(currentSong.id) : false
  );
  const toggleFavorite = useFavoritesStore((state) => state.toggleFavorite);
  const loopMode = useLoopMode();
  const isAbLoop = useABLoopStore((state) => state.isEnabled);
  const pointA = useABLoopStore((state) => state.pointA);
  const pointB = useABLoopStore((state) => state.pointB);
  // 起播很快时不闪「正在加载」，歌手名一直在
  const isSlow = useSlow(isLoading);
  const travel = useRouteTravel();
  const pathname = usePathname();

  if (!currentSong) return null;

  const status = errorMessage ? `播放错误：${errorMessage}` : isSlow ? "正在加载" : null;

  return (
    <aside
      data-fly="playbar"
      aria-label="播放控制"
      data-testid="play-bar"
      className={`paper ${styles.dock}`}
    >
      <PaperProgress loop={isAbLoop ? { a: pointA, b: pointB } : null} />
      <div className={styles.row}>
        <button
          type="button"
          title="打开播放页"
          onClick={() => {
            setCurrentView("player");
            if (pathname !== "/") travel("/");
          }}
          className={styles.song}
        >
          <span data-fly="playbar-cover" className={styles.cover}>
            <Image
              src={currentSong.cover || DEFAULT_COVER_SRC}
              alt=""
              fill
              sizes="52px"
              className="object-cover"
              unoptimized
            />
          </span>
          <span className={styles.text}>
            <b>{currentSong.title}</b>
            <span>
              {status ? (
                <span role="status" className={errorMessage ? "text-danger" : undefined}>
                  {status}
                </span>
              ) : (
                formatArtist(currentSong.artist)
              )}
            </span>
          </span>
        </button>

        <Transport />

        <div className={styles.end}>
          <SleepLeft />
          <PaperTime className={styles.time} />
          <button
            type="button"
            aria-pressed={isFavorite}
            aria-label={isFavorite ? "取消喜欢" : "喜欢"}
            title={isFavorite ? "取消喜欢" : "喜欢"}
            onClick={() => toggleFavorite(currentSong)}
            className={`${styles.icon} text-ink`}
          >
            <HeartMark key={currentSong.id} isOn={isFavorite} />
          </button>
          <button
            type="button"
            aria-label={`播放顺序：${loopMode.label}`}
            title={`${loopMode.label}，点击切换`}
            onClick={loopMode.cycle}
            className={styles.icon}
          >
            <PaperIcon name={loopMode.mode} />
          </button>
          <div className={styles.speed}>
            <FloatingSpeedControl />
          </div>
          <Volume />
          <button
            type="button"
            data-panel-prefetch="queue"
            aria-label={`接着放，${queueLength} 首`}
            title="接着放"
            onClick={() => openPanel("queue")}
            className={styles.queue}
          >
            <PaperIcon name="list" />
            <span className="tabular-nums">{queueLength}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}

export default PlayBar;
