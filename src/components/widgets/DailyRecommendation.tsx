"use client";

import React, { useMemo, useState, useEffect, useCallback, useLayoutEffect, useRef } from "react";
import { Waiting } from "@/components/paper/Waiting";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { EngravedDisc } from "@/components/paper/EngravedDisc";
import { fitTitle } from "@/components/paper/fitTitle";
import {
  SideSheet,
  SongRow,
  SwitchRow,
  Word,
  formatArtist,
  sheetStyles,
} from "@/components/paper/SideSheet";
import { useKnownCovers, useMissingCovers } from "@/hooks/useMissingCovers";
import { getSongSourceLabel } from "@/lib/recommendation/onlineSupplement";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { useQueueStore } from "@/store/queueStore";
import { useRecommendationStore } from "@/store/recommendationStore";
import { useFavoritesStore } from "@/store/favoritesStore";
import { useUIStore } from "@/store/uiStore";
import type { Song } from "@/types/song";
import { rejectRecommendation } from "@/store/actions/rejectActions";
import { createPlaylistOf } from "@/store/actions/songMenuActions";
import { AVAILABLE_RECOMMENDATION_MODES } from "@/utils/recommendationLogic";
import { useDailyRecommendation } from "@/hooks/useDailyRecommendation";
import { EmptyArt } from "@/components/paper/EmptyArt";
import styles from "./DailyRecommendation.module.css";

interface DailyRecommendationProps {
  isOpen: boolean;
  onClose: () => void;
}

/** 按一天的先后排，不按代码里的先后 */
const MODES = [...AVAILABLE_RECOMMENDATION_MODES].sort((a, b) => a.hour - b.hour);
const MODE_TABS = MODES.map((mode) => [mode.name, mode.name] as const);
/** 首推和屏幕上看得到的几行 */
const COVERS_AT_ONCE = 8;

function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

/** 首推的歌名：从大字号往下缩，到放得下为止 */
function PickTitle({ text }: { text: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const isWide = window.innerWidth >= 900;
      fitTitle(el, {
        max: Math.min(82, window.innerWidth * (isWide ? 0.06 : 0.12)),
        room: 180,
      });
    };
    fit();
    let alive = true;
    void document.fonts?.ready.then(() => alive && fit());
    window.addEventListener("resize", fit);
    return () => {
      alive = false;
      window.removeEventListener("resize", fit);
    };
  }, [text]);
  return (
    <h3 ref={ref} className={styles.title}>
      {text}
    </h3>
  );
}

export const DailyRecommendation: React.FC<DailyRecommendationProps> = ({ isOpen, onClose }) => {
  const {
    recommendation,
    isLoading,
    refreshRecommendation,
    switchMode,
    recommendationMode,
    reasons,
    failedCount,
    problems,
  } = useDailyRecommendation(isOpen);

  const addToQueue = useQueueStore((state) => state.addToQueue);
  const insertNext = useQueueStore((state) => state.insertNext);
  const history = useQueueStore((state) => state.history);
  const playQueue = useAudioStore((state) => state.playQueue);
  const currentSong = usePlayerStore((state) => state.currentSong);
  const isPlaying = usePlaybackClock((state) => state.isPlaying);
  const togglePlaybackIntent = useAudioStore((state) => state.togglePlaybackIntent);
  const showToast = useUIStore((state) => state.showToast);
  // memo：handlePlaySong 与快捷键 effect 都依赖它，每轮新建会让监听反复重绑
  const togglePlay = useCallback(() => togglePlaybackIntent(), [togglePlaybackIntent]);
  const rejected = useRecommendationStore((state) => state.negativeFeedback);
  const clearNegativeFeedback = useRecommendationStore((state) => state.clearNegativeFeedback);
  const playHistory = useRecommendationStore((state) => state.playHistory);
  const onlineSupplementEnabled = useRecommendationStore(
    (state) => state.onlineSupplementEnabled ?? true
  );
  const setOnlineSupplementEnabled = useRecommendationStore(
    (state) => state.setOnlineSupplementEnabled
  );
  // 订阅列表本身：只取 isFavorite 函数的话，点了「喜欢」字不会变
  const favorites = useFavoritesStore((state) => state.favorites);
  const isFavorite = (songId: string) => favorites.some((song) => song.id === songId);
  const toggleFavorite = useFavoritesStore((state) => state.toggleFavorite);

  const [pinnedExplanationId, setPinnedExplanationId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");

  // 说过不推的，连同今天已经挑好的一起拿掉
  const visibleRecommendation = useMemo(() => {
    const songIds = new Set(rejected.map(({ songId }) => songId));
    const artists = new Set(rejected.flatMap(({ artist }) => artist || []));
    return recommendation.filter(({ id, artist }) => !songIds.has(id) && !artists.has(artist));
  }, [rejected, recommendation]);

  // 行内实时检索过滤
  const recommendedSongs = useKnownCovers(visibleRecommendation);
  const displayedSongs = useMemo(() => {
    if (!searchQuery.trim()) return recommendedSongs;
    const q = searchQuery.toLowerCase().trim();
    return recommendedSongs.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        (s.artist && s.artist.toLowerCase().includes(q)) ||
        (s.album && s.album.toLowerCase().includes(q))
    );
  }, [recommendedSongs, searchQuery]);
  useMissingCovers(
    useMemo(() => (isOpen ? displayedSongs.slice(0, COVERS_AT_ONCE) : []), [isOpen, displayedSongs])
  );

  const totalDuration = useMemo(() => {
    return displayedSongs.reduce((acc, s) => acc + (s.duration || 0), 0);
  }, [displayedSongs]);

  // 本批构成：只展示能从数据里算出来的东西（歌手数、没听过的首数），不写装饰性指标。
  const batchComposition = useMemo(() => {
    const playedIds = new Set([
      ...playHistory.map((record) => record.songId),
      ...history.map((song) => song.id),
    ]);
    const artists = new Set(
      displayedSongs
        .map((song) => song.artist?.trim())
        .filter((artist): artist is string => !!artist)
    );
    const unplayed = displayedSongs.filter((song) => !playedIds.has(song.id)).length;
    return { artistCount: artists.size, unplayedCount: unplayed };
  }, [displayedSongs, history, playHistory]);

  const reasonsOf = (songId: string) => reasons.get(songId) ?? [];

  // Top Hero Track (Rank 01)
  const heroSong = displayedSongs[0] || null;
  const isHeroPlaying = currentSong?.id === heroSong?.id && isPlaying;
  // Sub-tracks (Rank 02 onwards)
  const subTracks = displayedSongs.slice(1);

  const handleRefresh = useCallback(() => {
    setPinnedExplanationId(null);
    refreshRecommendation();
  }, [refreshRecommendation]);

  const handleModeChange = (name: string) => {
    const mode = MODES.find((item) => item.name === name);
    if (!mode) return;
    switchMode(mode);
  };

  const handlePlayAll = () => {
    if (displayedSongs.length > 0) {
      playQueue(displayedSongs, 0);
      showToast(`正在播放每日推荐（共 ${displayedSongs.length} 首）`, "success", 2500);
    }
  };

  // useCallback：它在下面的快捷键 effect 依赖里，非 memo 会让 effect 每轮重新绑定监听
  const handlePlaySong = useCallback(
    (song: Song, index: number) => {
      if (currentSong?.id === song.id) {
        togglePlay();
      } else {
        playQueue(displayedSongs, index);
      }
    },
    [currentSong?.id, togglePlay, playQueue, displayedSongs]
  );

  const toggleExplanation = useCallback((songId: string) => {
    setPinnedExplanationId((current) => (current === songId ? null : songId));
  }, []);

  const handleSaveAsPlaylist = () => {
    if (displayedSongs.length === 0) return;
    const now = new Date();
    const title = `${now.getMonth() + 1}月${now.getDate()}日的每日推荐，${recommendationMode?.name || "精选"}`;
    if (!createPlaylistOf(title, displayedSongs, `存成了歌单「${title}」`)) {
      showToast("没存成，浏览器的空间可能满了", "error");
    }
  };

  const hasHeroMore = heroSong !== null && reasonsOf(heroSong.id).length > 1;
  // 快捷键：空格 播放/暂停首推，R 换一批，? 看推荐理由；Esc 由纸页自己管
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === " " && heroSong) {
        // 用键盘走到某个按钮上时，空格按的是那个按钮
        if (e.target instanceof HTMLElement && e.target.matches("button:focus-visible")) return;
        e.preventDefault();
        handlePlaySong(heroSong, 0);
      } else if (e.key === "?" && heroSong && hasHeroMore) {
        e.preventDefault();
        toggleExplanation(heroSong.id);
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        handleRefresh();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, heroSong, hasHeroMore, handlePlaySong, handleRefresh, toggleExplanation]);

  /** 只有一条理由时已经写在歌手旁边，不用再点开 */
  const hasMore = (songId: string) => reasonsOf(songId).length > 1;
  const renderReasons = (songId: string) =>
    hasMore(songId) && (
      <ul
        id={`recommendation-reasons-${songId}`}
        hidden={pinnedExplanationId !== songId}
        className={styles.reasons}
      >
        {reasonsOf(songId).map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
    );

  const renderSource = (song: Song) => {
    const label = getSongSourceLabel(song);
    // 理由里已经写了平台（例如「网易云热歌榜」）就不再说一遍
    if (!label || reasonsOf(song.id)[0]?.includes(label)) return null;
    return <span data-testid={`recommendation-source-${song.id}`}>，来自{label}</span>;
  };

  const renderWords = (song: Song) => (
    <>
      {hasMore(song.id) && (
        <Word
          aria-expanded={pinnedExplanationId === song.id}
          aria-controls={`recommendation-reasons-${song.id}`}
          onClick={() => toggleExplanation(song.id)}
        >
          为什么
        </Word>
      )}
      <Word aria-pressed={isFavorite(song.id)} onClick={() => toggleFavorite(song)}>
        {isFavorite(song.id) ? "已喜欢" : "喜欢"}
      </Word>
      <Word
        onClick={() => {
          insertNext(song);
          showToast(`下一首放《${song.title}》`, "info", 1800);
        }}
      >
        下一首放
      </Word>
      <Word title="以后不推这首" onClick={() => rejectRecommendation(song, "song")}>
        不推了
      </Word>
    </>
  );

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="每日推荐"
      full
      actions={
        <>
          <Word title="换一批（R）" disabled={isLoading} onClick={handleRefresh}>
            换一批
          </Word>
          <Word disabled={displayedSongs.length === 0} onClick={handleSaveAsPlaylist}>
            存成歌单
          </Word>
        </>
      }
    >
      <div className="mt-4 shrink-0">
        <TextTabs
          label="时段"
          value={recommendationMode?.name ?? ""}
          options={MODE_TABS}
          onChange={handleModeChange}
        />
      </div>

      <div className={`${styles.page} custom-scrollbar`}>
        {isLoading && !heroSong && !searchQuery ? (
          <Waiting className="text-soft">
            {failedCount > 0 ? `正在挑今天的歌，试过 ${failedCount} 首放不了的` : "正在挑今天的歌"}
          </Waiting>
        ) : !heroSong && !searchQuery ? (
          <>
            <EmptyArt kind="record" />
            <b className={sheetStyles.big}>
              {onlineSupplementEnabled ? "没找到能放的歌" : "曲库里还没有歌"}
            </b>
            <p className="mb-5 mt-3 text-soft">
              {!onlineSupplementEnabled
                ? "导入音乐或歌单，或者在设置里打开「每日推荐联网补充」。"
                : failedCount > 0
                  ? `试了 ${failedCount} 首都取不到播放链接。登录账号，或者在「全网搜歌」的音源管理里打开一个洛雪脚本，会好很多。`
                  : "没连上各平台的榜单，看看网络再试。"}
            </p>
            <Word onClick={handleRefresh}>再试一次</Word>
          </>
        ) : (
          <>
            {heroSong && (
              <button
                type="button"
                onClick={() => handlePlaySong(heroSong, 0)}
                aria-label={`${isHeroPlaying ? "暂停" : "播放"} ${heroSong.title}`}
                className={styles.disc}
              >
                <EngravedDisc song={heroSong} className={styles.fill} />
              </button>
            )}
            <div className={`${styles.column} custom-scrollbar`}>
              {heroSong && (
                <section aria-label="今日首推">
                  <PickTitle text={heroSong.title} />
                  <p className={styles.artist}>
                    {formatArtist(heroSong.artist)}
                    {heroSong.album && `，《${heroSong.album}》`}
                    {renderSource(heroSong)}
                  </p>
                  {reasonsOf(heroSong.id)[0] && (
                    <p
                      data-testid={`recommendation-reason-${heroSong.id}`}
                      className={styles.because}
                    >
                      推荐理由：{reasonsOf(heroSong.id)[0]}
                    </p>
                  )}
                  <div className={styles.buttons}>
                    <button type="button" className={sheetStyles.solid} onClick={handlePlayAll}>
                      播放全部
                    </button>
                    <button
                      type="button"
                      className={styles.outline}
                      onClick={() => (isHeroPlaying ? togglePlay() : playQueue([heroSong], 0))}
                    >
                      {isHeroPlaying ? "暂停" : "只听这首"}
                    </button>
                  </div>
                  <div className={styles.words}>
                    {renderWords(heroSong)}
                    <Word
                      onClick={() => {
                        addToQueue(heroSong);
                        showToast(`《${heroSong.title}》已加到最后`, "info", 1800);
                      }}
                    >
                      加到最后
                    </Word>
                  </div>
                  {renderReasons(heroSong.id)}
                </section>
              )}

              <div className={styles.head}>
                <h3 className={sheetStyles.group}>这一批还有</h3>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="按歌名或歌手筛选"
                  aria-label="筛选推荐曲目"
                  className={styles.filter}
                />
              </div>
              {subTracks.map((song, index) => (
                <React.Fragment key={song.id}>
                  <SongRow
                    song={song}
                    menu={{
                      after: [
                        { label: "不推这首", run: () => rejectRecommendation(song, "song") },
                        { label: "不推这位歌手", run: () => rejectRecommendation(song, "artist") },
                      ],
                    }}
                    number={index + 2}
                    title={song.title}
                    cover={song.cover}
                    note={
                      <>
                        {formatArtist(song.artist)}
                        {renderSource(song)}
                        {reasonsOf(song.id)[0] && (
                          <span
                            data-testid={`recommendation-reason-${song.id}`}
                            className={styles.rowReason}
                          >
                            <i>，</i>
                            {reasonsOf(song.id)[0]}
                          </span>
                        )}
                      </>
                    }
                    meta={
                      currentSong?.id === song.id
                        ? isPlaying
                          ? "正在放"
                          : "已暂停"
                        : song.duration > 0 && formatDuration(song.duration)
                    }
                    tools={renderWords(song)}
                    onClick={() => handlePlaySong(song, index + 1)}
                  />
                  {renderReasons(song.id)}
                </React.Fragment>
              ))}
              {subTracks.length === 0 && searchQuery && !heroSong && (
                <EmptyArt kind="lens" className="mb-2 mt-4 block h-24 w-auto shrink-0" />
              )}
              {isLoading && (
                <Waiting className="py-4 text-soft">
                  找到 {recommendation.length} 首能放的，还在试别的
                </Waiting>
              )}
              {subTracks.length === 0 && !isLoading && (
                <p className="py-4 text-soft">
                  {!searchQuery
                    ? "这一批只有一首。"
                    : heroSong
                      ? "只找到上面这一首。"
                      : "这一批里没有找到，换个词试试。"}
                </p>
              )}

              <h3 className={sheetStyles.group}>这一批怎么来的</h3>
              <p data-testid="recommendation-batch-composition" className="mb-4 text-soft">
                共 {displayedSongs.length} 首，约 {Math.round(totalDuration / 60)} 分钟，来自{" "}
                {batchComposition.artistCount} 位歌手，近期没听过的有{" "}
                {batchComposition.unplayedCount} 首。每一首都先试过能放
                {failedCount > 0 && `，放不了的 ${failedCount} 首没有拿出来`}。
                {problems.length > 0 && `这次没连上的有${problems.join("、")}。`}
              </p>
              <SwitchRow
                label="联网补充"
                note="从账号的每日推荐、公开榜单和同歌手里找；关掉后只用曲库和歌单里的歌"
                checked={onlineSupplementEnabled}
                onChange={(next) => {
                  setOnlineSupplementEnabled?.(next);
                  showToast(next ? "已开启联网补充" : "已关闭联网补充", "info", 1800);
                }}
              />
              <div className={sheetStyles.row}>
                <div className={sheetStyles.text}>
                  <b className={sheetStyles.name}>说过不推的</b>
                  <span className={sheetStyles.note}>
                    {rejected.length > 0
                      ? `记着 ${rejected.length} 条，清除后会重新出现`
                      : "还没有。点「不推了」，或在歌上点右键选「不推这位歌手」"}
                  </span>
                </div>
                <Word
                  aria-label="清除说过不推的"
                  disabled={rejected.length === 0}
                  onClick={() => {
                    clearNegativeFeedback();
                    showToast("已清除，以后会重新推", "success", 2000);
                  }}
                >
                  清除
                </Word>
              </div>
            </div>
          </>
        )}
      </div>
    </SideSheet>
  );
};
