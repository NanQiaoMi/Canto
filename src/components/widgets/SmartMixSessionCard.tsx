"use client";

import React, { useCallback, useMemo, useState } from "react";
import { BarSlider, SongRow, Word, formatArtist, sheetStyles } from "@/components/paper/SideSheet";
import { useAudioStore } from "@/store/audioStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { usePlayerStore } from "@/store/playerStore";
import { useRecommendationStore } from "@/store/recommendationStore";
import { useSmartMixStore } from "@/store/smartMixStore";
import { setMixSongs } from "@/store/actions/mixActions";
import {
  getRecentSongIds,
  getSongFeel,
  getSongLevel,
  rankMix,
} from "@/store/actions/candidateActions";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { DragList } from "@/components/player/DragList";
import { useCrossfadeStore } from "@/store/crossfadeStore";
import { orderByFlow } from "@/lib/mix/flowOrder";
import { MIX_SHAPES, arrangeByShape, moveItem, type MixShape } from "@/lib/mix/mixShape";
import { MixCurve, MixPreview } from "./mix/MixCurve";
import { useMeasureSongs } from "./mix/useMeasureSongs";
import mixStyles from "./mix/Mix.module.css";
import { canPlay } from "@/services/playability";
import { usePlayablePick } from "@/hooks/usePlayablePick";
import { isDemoSong } from "@/lib/recommendation/candidates";
import { MixSeedPicker } from "./MixSeedPicker";
import type { Song } from "@/types/song";
import type { SmartMixKnobs } from "@/lib/mix/sessionBuilder";

const DEFAULT_KNOBS: SmartMixKnobs = {
  energy: 0.65,
  familiarity: 0.45,
  length: 12,
};

const ROW_HEIGHT = 70;
const NO_SONGS: Song[] = [];
const keyOf = (song: Song) => song.id;
const sayMoved = (song: Song, to: number) => `${song.title}，移到第 ${to + 1} 首`;

/** 从一首歌排出一组，画成起伏线，拖动换先后。children 摆在选歌那一页的最下面 */
export function SmartMixSessionCard({ children }: { children?: React.ReactNode }) {
  const allSongs = usePlaylistStore((state) => state.songs);
  const songs = useMemo(() => allSongs.filter((song) => !isDemoSong(song)), [allSongs]);
  const playing = usePlayerStore((state) => state.currentSong);
  const online = useRecommendationStore((state) => state.onlineSupplementEnabled);
  const { pick, progress } = usePlayablePick();
  const playQueue = useAudioStore((state) => state.playQueue);
  const currentSession = useSmartMixStore((state) => state.currentSession);
  const start = useSmartMixStore((state) => state.start);
  const commitToQueue = useSmartMixStore((state) => state.commitToQueue);
  const saveCurrentAsPlaylist = useSmartMixStore((state) => state.saveCurrentAsPlaylist);
  const [knobs, setKnobs] = useState<SmartMixKnobs>(DEFAULT_KNOBS);
  const [chosenSeed, setChosenSeed] = useState<Song | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [playlistName, setPlaylistName] = useState("智能混音");
  const [statusMessage, setStatusMessage] = useState("");
  const seedSong =
    chosenSeed ?? (playing && !isDemoSong(playing) ? playing : null) ?? songs[0] ?? null;
  const canStart = seedSong !== null && progress === null;
  const sessionSongs = currentSession?.songs ?? NO_SONGS;
  const bpmDatabase = useCrossfadeStore((state) => state.bpmDatabase);
  const { measure, stop, progress: measuring } = useMeasureSongs();
  const [tab, setTab] = useState<"pick" | "list">(currentSession ? "list" : "pick");
  /** null：自己挪过，不再是哪一种 */
  const [shape, setShape] = useState<MixShape | null>("smooth");
  // bpmDatabase：量完节奏线要跟着变
  const levels = useMemo(
    () => (bpmDatabase ? sessionSongs.map(getSongLevel) : []),
    [sessionSongs, bpmDatabase]
  );
  const unmeasured = sessionSongs.filter(
    (song, index) => levels[index]?.kind !== "known" && song.audioUrl?.startsWith("stored://")
  );
  const isListShown = tab === "list" && sessionSongs.length > 0;

  const updateKnob = (key: keyof SmartMixKnobs, value: number) => {
    setKnobs((current) => ({ ...current, [key]: value }));
  };

  const build = async (exclude: ReadonlySet<string>, done: (count: number) => string) => {
    if (!seedSong) return;
    setStatusMessage("");
    let why: Record<string, string> = {};
    // 第一首是用户自己选的，不替用户换掉；其余的试过能放才进来
    const result = await pick(async (signal) => {
      const pool = await rankMix({ seed: seedSong, knobs, exclude, online, signal });
      why = pool.reasons;
      return pool.candidates.map(({ song }) => song);
    }, knobs.length - 1);
    if (!result) return;
    if (result.found.length === 0) {
      setStatusMessage(
        result.failed > 0
          ? `试了 ${result.failed} 首都放不了。登录账号，或者打开一个洛雪脚本再试。`
          : "没找到能接的歌。先导入歌曲，或者看看网络。"
      );
      return;
    }
    const session = start({
      seedSong,
      library: result.found,
      recentSongIds: getRecentSongIds(),
      knobs,
      feelOf: getSongFeel,
    });
    const seedPlays = await canPlay(seedSong).catch(() => false);
    const measured = session.songs.filter((song) => getSongLevel(song).kind === "known").length;
    setReasons(why);
    setShape("smooth");
    setTab("list");
    setPlaylistName(`从《${seedSong.title}》排的`);
    setStatusMessage(
      `${done(session.songs.length)}。` +
        (measured > 1
          ? `其中 ${measured} 首量过节奏或标过情绪，相近的接在一起。`
          : "这些歌还没量过节奏，先按关系远近接，同一位歌手不连着放。") +
        (seedPlays ? "" : `《${seedSong.title}》这次取不到播放链接，换一首开头更好。`)
    );
  };

  const handleStart = () =>
    void build(new Set(), (count) => `从《${seedSong?.title}》排出了 ${count} 首`);

  const playFrom = (index: number) => {
    if (!currentSession || currentSession.songs.length === 0) return;
    commitToQueue();
    playQueue(currentSession.songs, index);
    setStatusMessage(
      index === 0
        ? `正在放这 ${currentSession.songs.length} 首`
        : `从《${currentSession.songs[index].title}》开始放`
    );
  };
  const handleMove = useCallback(
    (from: number, to: number) => {
      setMixSongs(moveItem(sessionSongs, from, to));
      setShape(null);
    },
    [sessionSongs]
  );
  const handleShape = (next: MixShape) => {
    setShape(next);
    setMixSongs(
      next === "smooth"
        ? orderByFlow(sessionSongs, getSongFeel)
        : arrangeByShape(sessionSongs, next, (song) => getSongLevel(song).level)
    );
  };
  const handleMeasure = async () => {
    const { done, failed } = await measure(unmeasured);
    setStatusMessage(
      `量好了 ${done} 首的节奏，线已经改过。${failed > 0 ? `${failed} 首没量成。` : ""}想按新的排，再点一次「怎么走」。`
    );
  };

  const handleRegenerate = () =>
    void build(new Set(sessionSongs.map(({ id }) => id)), (count) => `换了一组，${count} 首`);

  const handleSave = () => {
    if (!currentSession || currentSession.songs.length === 0) return;
    const groupId = saveCurrentAsPlaylist(playlistName);
    if (!groupId) return;
    setStatusMessage(
      `已存成歌单「${playlistName.trim() || "智能混音"}」，${currentSession.songs.length} 首`
    );
  };

  const status = (
    <p role="status" aria-live="polite" className="shrink-0 py-2 text-soft empty:hidden">
      {progress ?? measuring ?? statusMessage}
    </p>
  );
  const renderRow = (song: Song, index: number) => {
    const { bpm } = getSongFeel(song);
    const why = index === 0 && song.id === currentSession?.seedSongId ? "第一首" : reasons[song.id];
    return (
      <SongRow
        song={song}
        menu={{
          after: [
            { label: "从这首放", run: () => playFrom(index) },
            ...(sessionSongs.length > 1
              ? [
                  {
                    label: "从这组拿掉",
                    run: () => setMixSongs(sessionSongs.filter(({ id }) => id !== song.id)),
                  },
                ]
              : []),
          ],
        }}
        number={index + 1}
        title={song.title}
        note={[formatArtist(song.artist), why].filter(Boolean).join("，")}
        cover={song.cover}
        meta={bpm ? `${Math.round(bpm)} 拍` : undefined}
        onClick={() => playFrom(index)}
      />
    );
  };

  return (
    <>
      {isListShown ? (
        <MixCurve
          songs={sessionSongs}
          levels={levels}
          bpmOf={(song) => getSongFeel(song).bpm}
          onMove={handleMove}
          onPlay={playFrom}
        />
      ) : (
        <MixPreview seed={seedSong} energy={knobs.energy} />
      )}
      {sessionSongs.length > 0 && (
        <div className="mt-4 shrink-0">
          <TextTabs
            label="智能混音"
            value={tab}
            options={[
              ["list", `这一组 ${sessionSongs.length}`],
              ["pick", "换个开头"],
            ]}
            onChange={setTab}
          />
        </div>
      )}
      {status}
      {isListShown ? (
        <>
          <div className={`${sheetStyles.sub} ${mixStyles.shapes}`}>
            <TextTabs
              label="怎么走"
              value={shape ?? ("" as MixShape)}
              options={MIX_SHAPES}
              onChange={handleShape}
            />
            {measuring ? (
              <Word onClick={stop}>停下</Word>
            ) : (
              unmeasured.length > 0 && (
                <Word onClick={() => void handleMeasure()}>
                  量一下 {unmeasured.length} 首的节奏
                </Word>
              )
            )}
          </div>
          <DragList
            rows={sessionSongs}
            rowHeight={ROW_HEIGHT}
            keyOf={keyOf}
            canReorder
            onMove={handleMove}
            sayMoved={sayMoved}
            renderRow={renderRow}
            renderLifted={(song) => (
              <SongRow title={song.title} note={formatArtist(song.artist)} cover={song.cover} />
            )}
          />
          <form
            className={`${sheetStyles.foot} ${mixStyles.foot}`}
            onSubmit={(event) => {
              event.preventDefault();
              handleSave();
            }}
          >
            <button type="button" className={sheetStyles.solid} onClick={() => playFrom(0)}>
              播放这一组
            </button>
            <Word onClick={handleRegenerate} disabled={!canStart}>
              换一组
            </Word>
            <input
              aria-label="歌单名字"
              value={playlistName}
              onChange={(event) => setPlaylistName(event.target.value)}
              maxLength={80}
              className={sheetStyles.field}
            />
            <button type="submit" className={sheetStyles.word}>
              存成歌单
            </button>
          </form>
        </>
      ) : (
        <section
          aria-label="从一首歌排下去"
          className={`${sheetStyles.body} custom-scrollbar mt-4 pb-8`}
        >
          <MixSeedPicker seed={seedSong} library={songs} onPick={setChosenSeed} />
          <BarSlider
            label="有劲"
            value={knobs.energy}
            max={1}
            step={0.05}
            display={`${Math.round(knobs.energy * 100)}%`}
            onChange={(value) => updateKnob("energy", value)}
          />
          <BarSlider
            label="熟悉"
            value={knobs.familiarity}
            max={1}
            step={0.05}
            display={`${Math.round(knobs.familiarity * 100)}%`}
            onChange={(value) => updateKnob("familiarity", value)}
          />
          <BarSlider
            label="几首"
            value={knobs.length}
            min={5}
            max={50}
            display={`${knobs.length} 首`}
            onChange={(value) => updateKnob("length", value)}
          />
          <div className="mt-4 flex shrink-0 flex-wrap items-center gap-x-6 gap-y-3">
            <button
              type="button"
              className={sheetStyles.solid}
              onClick={handleStart}
              disabled={!canStart}
            >
              {currentSession ? "重新排" : "排一组"}
            </button>
          </div>
          {children}
        </section>
      )}
    </>
  );
}
