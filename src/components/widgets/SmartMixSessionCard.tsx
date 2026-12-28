"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ListMusic, Play, RefreshCw, Save, SlidersHorizontal, Sparkles } from "lucide-react";
import { Button, Surface } from "@/components/ui/base";
import { useAudioStore } from "@/store/audioStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useSmartMixStore } from "@/store/smartMixStore";
import type { SmartMixKnobs } from "@/lib/mix/sessionBuilder";
import type { Song } from "@/types/song";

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
  const [playlistName, setPlaylistName] = useState("Smart Mix");
  const [statusMessage, setStatusMessage] = useState("选择一首种子曲目来创建智能混音。");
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
    setPlaylistName(`Smart Mix - ${seedSong.title}`);
    setStatusMessage(`Mix ready: ${session.songs.length} 首曲目 from ${seedSong.title}`);
  };

  const handlePlay = () => {
    if (!currentSession || currentSession.songs.length === 0) return;
    commitToQueue();
    playQueue(currentSession.songs, 0);
    setStatusMessage(`Queued ${currentSession.songs.length} Smart Mix 首曲目`);
  };

  const handleRegenerate = () => {
    const session = regenerate();
    if (!session) return;
    const seedTitle = session.songs[0]?.title || "the seed track";
    setStatusMessage(`Regenerated mix: ${session.songs.length} 首曲目 from ${seedTitle}`);
  };

  const handleSave = () => {
    if (!currentSession || currentSession.songs.length === 0) return;
    const groupId = saveCurrentAsPlaylist(playlistName);
    if (!groupId) return;
    setStatusMessage(
      `Saved ${currentSession.songs.length} 首曲目 to ${playlistName.trim() || "Smart Mix"}`
    );
  };

  return (
    <Surface level="content" className="border border-line p-5 text-fg">
      <div className="mb-5 flex items-start justify-between gap-4 pr-10">
        <div>
          <h3 className="text-title font-semibold text-fg">智能混音</h3>
          <p className="mt-0.5 text-body text-fg-secondary">
            从一首种子曲目和三个简单控制排出接着放的歌。
          </p>
        </div>
        <div className="shrink-0 rounded-control border border-line bg-surface-base px-2.5 py-1 text-caption text-fg-secondary">
          {sessionSongs.length > 0 ? `${sessionSongs.length} 首曲目` : "无混音"}
        </div>
      </div>

      <div
        role="status"
        aria-live="polite"
        className="mb-4 rounded-control border border-line bg-surface-base px-3 py-2 text-body text-fg-secondary"
      >
        {statusMessage}
      </div>

      <div className="mb-5 grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
        <label className="block">
          <span className="mb-1 block text-caption text-fg-tertiary">种子曲目</span>
          <select
            value={seedSong?.id || ""}
            onChange={(event) => setSelectedSeedId(event.target.value)}
            className="h-9 w-full rounded-control border border-line bg-surface-base px-3 text-body text-fg outline-none transition-colors focus:border-emphasis/60"
          >
            {songs.length === 0 ? (
              <option value="">请先导入歌曲</option>
            ) : (
              songs.slice(0, 80).map((song) => (
                <option key={song.id} value={song.id}>
                  {song.title} - {song.artist}
                </option>
              ))
            )}
          </select>
        </label>
        <Button
          variant="primary"
          size="md"
          onClick={handleStart}
          disabled={!canStart}
          icon={<Sparkles className="h-4 w-4" />}
          className="h-9 px-4"
        >
          Start mix
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <KnobSlider
          label="能量"
          value={knobs.energy}
          min={0}
          max={1}
          step={0.05}
          display={`${Math.round(knobs.energy * 100)}%`}
          onChange={(value) => updateKnob("energy", value)}
        />
        <KnobSlider
          label="熟悉度"
          value={knobs.familiarity}
          min={0}
          max={1}
          step={0.05}
          display={`${Math.round(knobs.familiarity * 100)}%`}
          onChange={(value) => updateKnob("familiarity", value)}
        />
        <LengthStepper value={knobs.length} onChange={(value) => updateKnob("length", value)} />
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="md"
          onClick={handleRegenerate}
          disabled={!currentSession}
          icon={<RefreshCw className="h-4 w-4" />}
        >
          重新生成
        </Button>
        <Button
          variant="secondary"
          size="md"
          onClick={handlePlay}
          disabled={!currentSession}
          icon={<Play className="h-4 w-4" />}
        >
          播放混音
        </Button>
      </div>

      <div className="mt-4 grid gap-2 md:grid-cols-[1fr_auto] md:items-end">
        <label className="block">
          <span className="mb-1 block text-caption text-fg-tertiary">保存为播放列表</span>
          <input
            value={playlistName}
            onChange={(event) => setPlaylistName(event.target.value)}
            maxLength={80}
            className="h-9 w-full rounded-control border border-line bg-surface-base px-3 text-body text-fg outline-none transition-colors placeholder:text-fg-tertiary focus:border-emphasis/60"
          />
        </label>
        <Button
          variant="secondary"
          size="md"
          onClick={handleSave}
          disabled={!currentSession}
          icon={<Save className="h-4 w-4" />}
          className="h-9"
        >
          保存播放列表
        </Button>
      </div>

      <div className="mt-5 space-y-2">
        {sessionSongs.length === 0 ? (
          <EmptyMixState />
        ) : (
          sessionSongs
            .slice(0, 6)
            .map((song, index) => <TrackPreview key={song.id} song={song} index={index} />)
        )}
        {sessionSongs.length > 6 && (
          <div className="text-center text-caption text-fg-tertiary">
            +{sessionSongs.length - 6} 队列中还有更多曲目
          </div>
        )}
      </div>
    </Surface>
  );
}

function KnobSlider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="rounded-card border border-line bg-surface-base p-3">
      <div className="mb-2 flex items-center justify-between gap-2 text-caption text-fg-secondary">
        <span className="inline-flex items-center gap-1.5">
          <SlidersHorizontal className="h-3.5 w-3.5 text-fg-tertiary" aria-hidden="true" />
          {label}
        </span>
        <span className="tabular-nums text-fg">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-white"
      />
    </label>
  );
}

function LengthStepper({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const change = (delta: number) => onChange(Math.max(5, Math.min(50, value + delta)));
  return (
    <div className="rounded-card border border-line bg-surface-base p-3">
      <div className="mb-2 flex items-center justify-between text-caption text-fg-secondary">
        <span>长度</span>
        <span className="tabular-nums text-fg">{value} 首曲目</span>
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => change(-1)}
          aria-label="减少混音长度"
          className="h-8 w-8 px-0"
        >
          -
        </Button>
        <input
          type="number"
          min={5}
          max={50}
          value={value}
          onChange={(event) => onChange(Math.max(5, Math.min(50, Number(event.target.value))))}
          className="h-8 min-w-0 flex-1 rounded-control border border-line bg-surface-content px-2 text-center text-body tabular-nums text-fg outline-none focus:border-emphasis/60"
        />
        <Button
          variant="secondary"
          size="sm"
          onClick={() => change(1)}
          aria-label="增加混音长度"
          className="h-8 w-8 px-0"
        >
          +
        </Button>
      </div>
    </div>
  );
}

function EmptyMixState() {
  return (
    <div className="rounded-card border border-dashed border-line bg-surface-base p-5 text-center">
      <ListMusic className="mx-auto mb-2 h-5 w-5 text-fg-tertiary" aria-hidden="true" />
      <p className="text-body text-fg-secondary">开始混音以预览前几首曲目。</p>
    </div>
  );
}

function TrackPreview({ song, index }: { song: Song; index: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.03 }}
      className="flex items-center gap-3 rounded-control border border-line bg-surface-base px-3 py-2"
    >
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-control border border-line bg-surface-content text-caption tabular-nums text-fg-secondary">
        {index + 1}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-body font-medium text-fg">{song.title}</div>
        <div className="truncate text-caption text-fg-tertiary">{song.artist}</div>
      </div>
      {song.genre && (
        <div className="shrink-0 rounded-control border border-line bg-surface-content px-2 py-0.5 text-caption text-fg-tertiary">
          {song.genre}
        </div>
      )}
    </motion.div>
  );
}
