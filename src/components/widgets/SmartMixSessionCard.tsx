"use client";

import React, { useMemo, useState } from "react";
import { SelectRow } from "@/components/audio/AudioTool";
import { BarSlider, SongRow, Word, formatArtist, sheetStyles } from "@/components/paper/SideSheet";
import { useAudioStore } from "@/store/audioStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useSmartMixStore } from "@/store/smartMixStore";
import type { SmartMixKnobs } from "@/lib/mix/sessionBuilder";

const DEFAULT_KNOBS: SmartMixKnobs = {
  energy: 0.65,
  familiarity: 0.45,
  length: 12,
};

export function SmartMixSessionCard() {
  const songs = usePlaylistStore((state) => state.songs);
  const playQueue = useAudioStore((state) => state.playQueue);
  const currentSession = useSmartMixStore((state) => state.currentSession);
  const start = useSmartMixStore((state) => state.start);
  const regenerate = useSmartMixStore((state) => state.regenerate);
  const commitToQueue = useSmartMixStore((state) => state.commitToQueue);
  const saveCurrentAsPlaylist = useSmartMixStore((state) => state.saveCurrentAsPlaylist);
  const [knobs, setKnobs] = useState<SmartMixKnobs>(DEFAULT_KNOBS);
  const [selectedSeedId, setSelectedSeedId] = useState<string>("");
  const [playlistName, setPlaylistName] = useState("智能混音");
  const [statusMessage, setStatusMessage] = useState("");
  const seedSong = useMemo(
    () => songs.find((song) => song.id === selectedSeedId) || songs[0] || null,
    [selectedSeedId, songs]
  );
  const recentSongIds = useMemo(() => songs.slice(0, 5).map((song) => song.id), [songs]);

  const canStart = Boolean(seedSong) && songs.length > 0;
  const sessionSongs = currentSession?.songs || [];

  const updateKnob = (key: keyof SmartMixKnobs, value: number) => {
    setKnobs((current) => ({ ...current, [key]: value }));
  };

  const handleStart = () => {
    if (!seedSong) return;
    const session = start({
      seedSong,
      library: songs,
      recentSongIds,
      knobs,
    });
    setPlaylistName(`从《${seedSong.title}》排的`);
    setStatusMessage(`从《${seedSong.title}》排出了 ${session.songs.length} 首`);
  };

  const handlePlay = () => {
    if (!currentSession || currentSession.songs.length === 0) return;
    commitToQueue();
    playQueue(currentSession.songs, 0);
    setStatusMessage(`正在放这 ${currentSession.songs.length} 首`);
  };

  const handleRegenerate = () => {
    const session = regenerate();
    if (!session) return;
    setStatusMessage(`换了一组，${session.songs.length} 首`);
  };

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
      <SelectRow
        label="从哪首开始"
        value={seedSong?.id || ""}
        options={
          songs.length === 0
            ? [["", "先导入歌曲"]]
            : songs
                .slice(0, 80)
                .map((song) => [song.id, `${song.title}，${formatArtist(song.artist)}`] as const)
        }
        disabled={songs.length === 0}
        onChange={setSelectedSeedId}
      />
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
            <Word onClick={handleRegenerate}>换一组</Word>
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
        {statusMessage}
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
                note={formatArtist(song.artist)}
                cover={song.cover}
                meta={song.genre}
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
