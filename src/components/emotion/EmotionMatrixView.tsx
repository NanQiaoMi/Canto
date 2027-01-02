"use client";

import React, { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { EmptyLibrary } from "@/components/library/EmptyLibrary";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import { useIntegratedAudioPipeline } from "@/lib/audio/useIntegratedAudioPipeline";
import { renameArea, useAreaNames } from "@/lib/emotion/areaNames";
import { EMOTION_LOCAL_ESTIMATE_NOTICE } from "@/lib/emotion/localEmotionEstimator";
import {
  areaAt,
  calmFirst,
  isInside,
  MOOD_AREAS,
  nearestTo,
  songsAlong,
  type Spot,
} from "@/lib/emotion/moodMap";
import { openSongMenu, songMenu, type SongMenuOptions } from "@/lib/songMenu/songMenu";
import { forgetPlace, placeSong } from "@/store/actions/emotionPlaceActions";
import { createPlaylistOf } from "@/store/actions/songMenuActions";
import { toast } from "@/store/actions/uiActions";
import { useAIStore } from "@/store/aiStore";
import { useAudioStore } from "@/store/audioStore";
import { useCrossfadeStore } from "@/store/crossfadeStore";
import { setEmotionCallbacks, useEmotionStore } from "@/store/emotionStore";
import { usePanelStore } from "@/store/panelStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useQueueStore } from "@/store/queueStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import type { EmotionPoint } from "@/types/emotion";
import type { Song } from "@/types/song";
import EmotionVisualizer, { type MapHandle, type MapTool } from "./EmotionVisualizer";
import { AreaGrid, SongCard, SongSet } from "./MoodPicks";
import styles from "./EmotionMatrix.module.css";

/** 挑了什么。歌是现算的，位置一变跟着变 */
type Pick =
  | { kind: "song"; id: string }
  | { kind: "area"; id: string }
  | { kind: "circle"; spots: Spot[] }
  | { kind: "line"; spots: Spot[] }
  | { kind: "similar"; id: string };

const TOOLS = [
  ["look", "看"],
  ["circle", "圈一片"],
  ["line", "画条线"],
] as const;
const HOW: Record<MapTool, string> = {
  look: "点封面就播放，点名字挑一整片。拖动挪地图，滚轮或两指放大，叠住的封面会露出来。",
  circle: "把想要的歌圈起来，松手就挑好了。",
  line: "从哪种心情开始，画到哪种心情结束，歌照着线排。",
};
const MAX_COUNT = 60;
const NO_IDS: string[] = [];

interface EmotionMatrixViewProps {
  isOpen: boolean;
  onClose: () => void;
}

const EmotionMatrixView: React.FC<EmotionMatrixViewProps> = ({ isOpen, onClose }) => {
  const songs = usePlaylistStore(selectSongs);
  const points = useEmotionStore((state) => state.points);
  const viewMode = useEmotionStore((state) => state.viewMode);
  const setViewMode = useEmotionStore((state) => state.setViewMode);
  const searchQuery = useEmotionStore((state) => state.searchQuery);
  const setSearchQuery = useEmotionStore((state) => state.setSearchQuery);
  const initializePoints = useEmotionStore((state) => state.initializePoints);
  const autoTagBatch = useEmotionStore((state) => state.autoTagBatch);
  const stopTagging = useEmotionStore((state) => state.stopTagging);
  const taggingStatus = useEmotionStore((state) => state.taggingStatus);

  const aiEnabled = useAIStore((state) => state.isEnabled);
  const aiConfigs = useAIStore((state) => state.configs);
  const activeConfigId = useAIStore((state) => state.activeConfigId);
  const bpmDatabase = useCrossfadeStore((state) => state.bpmDatabase);
  const openPanel = usePanelStore((state) => state.openPanel);

  const activeAIConfig = useMemo(() => {
    const selected = aiConfigs.find((c) => c.id === activeConfigId) ?? aiConfigs[0] ?? null;
    return selected && selected.apiKey?.trim() ? selected : null;
  }, [aiConfigs, activeConfigId]);

  const hasAIConfig = Boolean(aiEnabled && activeAIConfig);

  const bpmBySongId = useMemo(
    () => new Map(bpmDatabase.map((info) => [info.songId, info])),
    [bpmDatabase]
  );

  useEffect(() => {
    if (!isOpen) return;
    setEmotionCallbacks({
      getSongs: () => songs,
      getAIConfig: () => ({
        isEnabled: aiEnabled,
        config: activeAIConfig
          ? {
              id: activeAIConfig.id,
              apiKey: activeAIConfig.apiKey,
              baseUrl: activeAIConfig.baseUrl,
              model: activeAIConfig.model,
            }
          : null,
      }),
      getBPMInfo: (songId) => bpmBySongId.get(songId),
    });
    initializePoints(songs);
  }, [isOpen, songs, aiEnabled, activeAIConfig, bpmBySongId, initializePoints]);

  const provenanceSummary = useMemo(() => {
    if (songs.length === 0) {
      return "曲库里还没有歌";
    }
    const aiCount = points.filter((p) => p.source === "ai").length;
    const ownCount = points.filter((p) => p.source === "manual").length;
    const own = ownCount > 0 ? `，自己标了 ${ownCount} 首` : "";
    if (!hasAIConfig) {
      return EMOTION_LOCAL_ESTIMATE_NOTICE + own;
    }
    if (aiCount === 0) {
      return `位置是按节拍、调式和歌词估的，还没问过 AI${own}`;
    }
    if (aiCount + ownCount < points.length) {
      return `AI 看过 ${aiCount} 首，其余 ${points.length - aiCount - ownCount} 首是估的${own}`;
    }
    return `${aiCount} 首都由 AI 看过${own}`;
  }, [songs.length, points, hasAIConfig]);

  const handleAnalyze = () => {
    // 自己标过位置的不动
    const own = new Set(points.filter((p) => p.source === "manual").map((p) => p.id));
    const rest = songs.filter(({ id }) => !own.has(id));
    if (rest.length > 0) void autoTagBatch(rest.map(({ id }) => id));
    else if (songs.length > 0) toast.info("每首的位置都是你自己标的，没有要重新看的");
  };

  const mapRef = useRef<MapHandle>(null);
  const [tool, setTool] = useState<MapTool>("look");
  const [pick, setPick] = useState<Pick | null>(null);
  const [placingId, setPlacingId] = useState<string | null>(null);
  const [count, setCount] = useState(20);
  const nameOf = useAreaNames();
  const playingId = usePlayerStore((state) => state.currentSong?.id);
  const playSong = useAudioStore((state) => state.playSong);
  const setQueue = useQueueStore((state) => state.setQueue);
  const addToQueue = useQueueStore((state) => state.addToQueue);
  const { playTrackWithPipeline } = useIntegratedAudioPipeline();

  const songById = useMemo(() => new Map(songs.map((song) => [song.id, song])), [songs]);
  const pickedPoint =
    pick?.kind === "song" || pick?.kind === "similar"
      ? points.find(({ id }) => id === pick.id)
      : undefined;
  const pickedPoints = useMemo((): EmotionPoint[] => {
    if (pick?.kind === "area") return calmFirst(points.filter((p) => areaAt(p).id === pick.id));
    if (pick?.kind === "circle") return calmFirst(points.filter((p) => isInside(p, pick.spots)));
    if (pick?.kind === "line") return songsAlong(pick.spots, points, count);
    if (pick?.kind !== "similar") return [];
    const target = points.find(({ id }) => id === pick.id);
    return target ? [target, ...nearestTo(target, points, count - 1)] : [];
  }, [pick, points, count]);
  const pickedSongs = useMemo(
    () => pickedPoints.flatMap(({ id }) => songById.get(id) ?? []),
    [pickedPoints, songById]
  );
  const pickedIds = useMemo(
    () => (pick?.kind === "song" ? [pick.id] : pickedPoints.map(({ id }) => id)),
    [pick, pickedPoints]
  );
  const area = pick?.kind === "area" ? MOOD_AREAS.find(({ id }) => id === pick.id) : undefined;

  const handleDraw = (spots: Spot[]) => {
    const isLine = tool === "line";
    const found = isLine
      ? songsAlong(spots, points, count)
      : points.filter((p) => isInside(p, spots));
    if (found.length === 0) {
      toast.info(isLine ? "这条线附近没有歌，换个地方画" : "圈里没有歌，换个地方圈");
      return;
    }
    setPick({ kind: isLine ? "line" : "circle", spots });
  };
  const handlePick = ({ id }: EmotionPoint) => {
    const song = songById.get(id);
    if (song) playSong(song);
    // 正看着一批时点其中一首，那一批还留着
    if (!pick || pick.kind === "song") setPick({ kind: "song", id });
  };
  const playPicked = (from: Song | undefined = pickedSongs[0]) => {
    if (!from) return;
    setQueue(pickedSongs);
    void playTrackWithPipeline(from);
  };
  const menuOf = ({ id }: Song): SongMenuOptions => ({
    after: [
      { label: "找相似", run: () => setPick({ kind: "similar", id }) },
      {
        label: "挪位置",
        run: () => {
          setPick({ kind: "song", id });
          setPlacingId(id);
        },
      },
    ],
  });

  // Esc 一层层来：不挪了、放开挑的歌、收起画笔，最后才关面板
  const stepBack = useEffectEvent((): boolean => {
    if (placingId) setPlacingId(null);
    else if (pick) setPick(null);
    else if (tool !== "look") setTool("look");
    else return false;
    return true;
  });
  const stageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || songMenu.get()) return;
      // 上面还开着别的面板，先让它关
      const dialogs = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')];
      if (dialogs.some((dialog) => !dialog.contains(stageRef.current))) return;
      if (!stepBack()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isOpen]);

  const setTitle =
    pick?.kind === "similar"
      ? `像《${pickedPoint?.title ?? ""}》`
      : pick?.kind === "line"
        ? "照着线排的"
        : pick?.kind === "circle"
          ? "圈出来的"
          : area
            ? nameOf(area)
            : "";
  const setNote =
    pick?.kind === "similar"
      ? "位置离它最近的，由近到远"
      : pick?.kind === "line"
        ? "从线头到线尾"
        : "从安静排到有劲";

  return (
    <SideSheet
      full
      isOpen={isOpen}
      onClose={onClose}
      title="情绪矩阵"
      actions={
        taggingStatus ? (
          <Word onClick={stopTagging}>
            停下（{taggingStatus.current}/{taggingStatus.total}）
          </Word>
        ) : hasAIConfig ? (
          <Word disabled={songs.length === 0} onClick={handleAnalyze}>
            让 AI 看一遍
          </Word>
        ) : (
          <>
            <Word disabled={songs.length === 0} onClick={handleAnalyze}>
              重新估一遍
            </Word>
            <Word onClick={() => openPanel("aiSettings")}>设置 AI</Word>
          </>
        )
      }
    >
      <div className={`${sheetStyles.sub} ${styles.extra}`} data-hidden={pick ? "" : undefined}>
        <span data-testid="emotion-status-notice">{provenanceSummary}</span>
        <TextTabs
          label="怎么看"
          value={viewMode}
          options={[
            ["matrix", "看封面"],
            ["heatmap", "看疏密"],
          ]}
          onChange={setViewMode}
        />
      </div>
      <input
        type="search"
        value={searchQuery}
        onChange={(event) => setSearchQuery(event.target.value)}
        placeholder="找歌名或歌手，找到的会标出来"
        aria-label="找歌名或歌手"
        data-hidden={pick ? "" : undefined}
        className={`${sheetStyles.field} ${styles.extra} mt-3 shrink-0`}
      />
      {songs.length === 0 ? (
        <EmptyLibrary hint="导入歌曲后，会按节拍、调式和歌词给每首歌找一个位置。" />
      ) : (
        <>
          <div className={styles.tools}>
            <TextTabs
              label="在地图上做什么"
              value={tool}
              options={TOOLS}
              onChange={(next) => {
                setTool(next);
                setPlacingId(null);
              }}
            />
            <div>
              <Word onClick={() => mapRef.current?.zoomBy(1.6)}>放大</Word>
              <Word onClick={() => mapRef.current?.zoomBy(1 / 1.6)}>缩小</Word>
              <Word onClick={() => mapRef.current?.showAll()}>看全部</Word>
            </div>
          </div>
          <div ref={stageRef} className={styles.stage}>
            <EmotionVisualizer
              handleRef={mapRef}
              tool={tool}
              picked={pick ? pickedIds : NO_IDS}
              isNumbered={pick?.kind === "line"}
              trail={
                pick?.kind === "line" || pick?.kind === "circle"
                  ? { spots: pick.spots, isClosed: pick.kind === "circle" }
                  : null
              }
              playingId={playingId}
              placingId={placingId}
              onPick={handlePick}
              onMenu={(event, { id }) => {
                const song = songById.get(id);
                if (song) openSongMenu(event, song, menuOf(song));
              }}
              onArea={(id) => {
                if (points.some((p) => areaAt(p).id === id)) setPick({ kind: "area", id });
              }}
              onEmpty={() => {
                if (pick?.kind === "song") setPick(null);
              }}
              onDraw={handleDraw}
              onPlace={(id, spot) => {
                setPlacingId(null);
                placeSong(id, songById.get(id)?.title ?? "", spot.x, spot.y);
              }}
            />
            <div className={styles.side}>
              {!pick || (pick.kind === "song" && !pickedPoint) ? (
                <AreaGrid points={points} onArea={(id) => setPick({ kind: "area", id })} />
              ) : pick.kind === "song" && pickedPoint ? (
                <SongCard
                  point={pickedPoint}
                  isPlacing={placingId === pickedPoint.id}
                  onPlay={() => handlePick(pickedPoint)}
                  onSimilar={() => setPick({ kind: "similar", id: pickedPoint.id })}
                  onPlace={(isOn) => setPlacingId(isOn ? pickedPoint.id : null)}
                  onForget={() => forgetPlace(pickedPoint.id, pickedPoint.title)}
                />
              ) : (
                <SongSet
                  key={"id" in pick ? pick.id + pick.kind : pick.kind}
                  title={setTitle}
                  note={setNote}
                  songs={pickedSongs}
                  playingId={playingId}
                  count={
                    pick.kind === "line" || pick.kind === "similar"
                      ? {
                          value: count,
                          max: Math.min(MAX_COUNT, points.length),
                          onChange: setCount,
                        }
                      : undefined
                  }
                  onRename={
                    area &&
                    ((name) => {
                      if (!renameArea(area.id, name))
                        toast.error("名字没存进去，浏览器给的空间满了");
                    })
                  }
                  menuOf={menuOf}
                  onPlay={playPicked}
                  onEnqueue={() => {
                    pickedSongs.forEach((song) => addToQueue(song));
                    toast.success(`${pickedSongs.length} 首歌加到了「接着放」最后`);
                  }}
                  onSave={(name) =>
                    createPlaylistOf(
                      name,
                      pickedSongs,
                      `存成了歌单「${name}」，${pickedSongs.length} 首`
                    )
                  }
                  onClear={() => setPick(null)}
                />
              )}
            </div>
          </div>
          <p
            data-hidden={pick ? "" : undefined}
            className={`${styles.extra} shrink-0 py-3 text-soft`}
          >
            {HOW[tool]}
          </p>
        </>
      )}
    </SideSheet>
  );
};

export default EmotionMatrixView;
