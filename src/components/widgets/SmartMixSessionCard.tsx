"use client";

import React, { useMemo, useState } from "react";
import { BarSlider, SongRow, Word, formatArtist, sheetStyles } from "@/components/paper/SideSheet";
import { useAudioStore } from "@/store/audioStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { usePlayerStore } from "@/store/playerStore";
import { useRecommendationStore } from "@/store/recommendationStore";
import { useSmartMixStore } from "@/store/smartMixStore";
import { getRecentSongIds, getSongFeel, rankMix } from "@/store/actions/candidateActions";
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

export function SmartMixSessionCard() {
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
  const sessionSongs = currentSession?.songs || [];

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
    const measured = session.songs.filter((song) => {
      const { bpm, mood } = getSongFeel(song);
      return bpm || mood;
    }).length;
    setReasons(why);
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

  const handlePlay = () => {
    if (!currentSession || currentSession.songs.length === 0) return;
    commitToQueue();
    playQueue(currentSession.songs, 0);
    setStatusMessage(`正在放这 ${currentSession.songs.length} 首`);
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

  return (
    <section aria-label="从一首歌排下去" className="shrink-0">
      <h3 className={sheetStyles.group}>从一首歌排下去</h3>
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
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        {currentSession ? (
          <>
            <button type="button" className={sheetStyles.solid} onClick={handlePlay}>
              播放这一组
            </button>
            <Word onClick={handleStart} disabled={!canStart}>
              重新排
            </Word>
            <Word onClick={handleRegenerate} disabled={!canStart}>
              换一组
            </Word>
          </>
        ) : (
          <button
            type="button"
            className={sheetStyles.solid}
            onClick={handleStart}
            disabled={!canStart}
          >
            排一组
          </button>
        )}
      </div>
      <p role="status" aria-live="polite" className="mt-3 text-soft">
        {progress ?? statusMessage}
      </p>

      {sessionSongs.length > 0 && (
        <>
          <div className="mt-4">
            {sessionSongs.map((song, index) => (
              <SongRow
                key={song.id}
                song={song}
                number={index + 1}
                title={song.title}
                note={`${formatArtist(song.artist)}，${index === 0 ? "第一首" : (reasons[song.id] ?? "曲库里的歌")}`}
                cover={song.cover}
                meta={
                  getSongFeel(song).bpm ? `${Math.round(getSongFeel(song).bpm ?? 0)} 拍` : undefined
                }
              />
            ))}
          </div>
          <form
            className="mt-4 flex items-end gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              handleSave();
            }}
          >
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
      )}
    </section>
  );
}
