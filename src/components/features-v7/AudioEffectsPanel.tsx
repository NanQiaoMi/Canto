"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  GitCompareArrows,
  Layers,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

import { Button, ListRow, Surface } from "@/components/ui/base";
import { AudioEffectType, EFFECT_SCENES, useAudioEffectsStore } from "@/store/audioEffectsStore";

interface AudioEffectsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const effectIcons: Partial<Record<AudioEffectType, React.ComponentType<{ className?: string }>>> = {
  reverb: Sparkles,
  stereoWidener: Layers,
  megaBass: Activity,
  autoPan: Shuffle,
  vinyl: RotateCcw,
  phaser: GitCompareArrows,
};

type PanelTab = "presets" | "scenes" | "effects";

export function AudioEffectsPanel({ isOpen, onClose }: AudioEffectsPanelProps) {
  const commitEffectIntensity = useAudioEffectsStore((state) => state.commitEffectIntensity);
  const effects = useAudioEffectsStore((state) => state.effects);
  const isEnabled = useAudioEffectsStore((state) => state.isEnabled);
  const setIsEnabled = useAudioEffectsStore((state) => state.setIsEnabled);
  const toggleEffect = useAudioEffectsStore((state) => state.toggleEffect);
  const setEffectIntensity = useAudioEffectsStore((state) => state.setEffectIntensity);
  const resetAllEffects = useAudioEffectsStore((state) => state.resetAllEffects);
  const activeScene = useAudioEffectsStore((state) => state.activeScene);
  const applyScene = useAudioEffectsStore((state) => state.applyScene);
  const clearScene = useAudioEffectsStore((state) => state.clearScene);
  const randomize = useAudioEffectsStore((state) => state.randomize);
  const shuffleIntensity = useAudioEffectsStore((state) => state.shuffleIntensity);
  const savedPresets = useAudioEffectsStore((state) => state.savedPresets);
  const savePreset = useAudioEffectsStore((state) => state.savePreset);
  const loadPreset = useAudioEffectsStore((state) => state.loadPreset);
  const deletePreset = useAudioEffectsStore((state) => state.deletePreset);
  const presets = useAudioEffectsStore((state) => state.presets);
  const activePresetId = useAudioEffectsStore((state) => state.activePresetId);
  const morphState = useAudioEffectsStore((state) => state.morphState);
  const morphTo = useAudioEffectsStore((state) => state.morphTo);
  const setMorphT = useAudioEffectsStore((state) => state.setMorphT);

  const [activeTab, setActiveTab] = useState<PanelTab>("presets");
  const [presetName, setPresetName] = useState("");
  const [previousPresetId, setPreviousPresetId] = useState<string | null>(null);
  // S2-2: 拖动中的显示值走本地 draft，音频写入按 rAF 合并，一帧最多一次。
  const [draftIntensities, setDraftIntensities] = useState<
    Partial<Record<AudioEffectType, number>>
  >({});
  const pendingIntensityRef = useRef<Partial<Record<AudioEffectType, number>>>({});
  const frameRef = useRef<number | null>(null);

  const flushPendingIntensity = useCallback(() => {
    const pending = pendingIntensityRef.current;
    pendingIntensityRef.current = {};
    for (const [effectId, value] of Object.entries(pending) as [AudioEffectType, number][]) {
      setEffectIntensity(effectId, value);
    }
  }, [setEffectIntensity]);

  const scheduleIntensityFlush = useCallback(() => {
    if (frameRef.current !== null) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      flushPendingIntensity();
    });
  }, [flushPendingIntensity]);

  useEffect(
    () => () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    },
    []
  );

  const handleIntensityChange = (effectId: AudioEffectType, value: number) => {
    setDraftIntensities((draft) => ({ ...draft, [effectId]: value }));
    pendingIntensityRef.current[effectId] = value;
    scheduleIntensityFlush();
  };

  const handleIntensityCommit = (effectId: AudioEffectType) => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    flushPendingIntensity();
    // 结构型参数（如 WaveShaper.curve）只在拖动结束后提交一次。
    commitEffectIntensity(effectId);
    setDraftIntensities((draft) => {
      const next = { ...draft };
      delete next[effectId];
      return next;
    });
  };

  const activeEffectCount = useMemo(
    () => Object.values(effects).filter((effect) => effect.enabled).length,
    [effects]
  );

  const visibleEffects = useMemo(
    () =>
      Object.values(effects).filter((effect) =>
        ["reverb", "stereoWidener", "megaBass", "autoPan", "vinyl", "phaser"].includes(effect.id)
      ),
    [effects]
  );

  const handleApplyPreset = (presetId: string) => {
    if (activePresetId && activePresetId !== presetId) {
      setPreviousPresetId(activePresetId);
    }
    morphTo(presetId, 800);
  };

  const handleABCompare = () => {
    if (!previousPresetId) return;
    const current = activePresetId;
    morphTo(previousPresetId, 600);
    setPreviousPresetId(current);
  };

  const handleSavePreset = () => {
    const name = presetName.trim();
    if (!name) return;
    savePreset(name);
    setPresetName("");
  };

  const tabs: { id: PanelTab; label: string }[] = [
    { id: "presets", label: "Presets" },
    { id: "scenes", label: "Scenes" },
    { id: "effects", label: "Effects" },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-black/60"
            onClick={onClose}
          />

          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 26, stiffness: 210 }}
            className="fixed bottom-0 left-0 right-0 top-16 z-50 flex flex-col"
          >
            <Surface
              level="float"
              role="dialog"
              aria-modal="true"
              aria-labelledby="audio-effects-title"
              className="flex h-full w-full flex-col rounded-b-none border-x-0 border-b-0"
            >
              <div className="mx-auto flex h-full w-full max-w-6xl flex-col p-6">
                <header className="mb-4 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 id="audio-effects-title" className="text-title font-semibold text-fg">
                        Audio Effects
                      </h2>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-control border px-2 py-0.5 text-caption font-medium ${
                          isEnabled && activeEffectCount > 0
                            ? "border-emerald-400/30 bg-emerald-500/15 text-success"
                            : "border-line bg-surface-content text-fg-tertiary"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full ${
                            isEnabled && activeEffectCount > 0 ? "bg-success" : "bg-white/25"
                          }`}
                        />
                        {activeEffectCount} active
                      </span>
                    </div>
                    <p className="mt-0.5 text-caption text-fg-tertiary">
                      {activeEffectCount} active effects
                      {activePresetId
                        ? ` - ${presets.find((preset) => preset.id === activePresetId)?.name}`
                        : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isEnabled}
                      onClick={() => setIsEnabled(!isEnabled)}
                      className={`relative h-8 w-14 rounded-full border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                        isEnabled
                          ? "border-emerald-400/40 bg-emerald-500/25 shadow-glow"
                          : "border-line bg-surface-content"
                      }`}
                      aria-label={isEnabled ? "Disable audio effects" : "Enable audio effects"}
                    >
                      <motion.span
                        animate={{ x: isEnabled ? 26 : 3 }}
                        className={`absolute top-1 h-6 w-6 rounded-full ${
                          isEnabled ? "bg-success" : "bg-fg-secondary"
                        }`}
                      />
                    </button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={onClose}
                      aria-label="Close audio effects"
                      icon={<X className="h-4 w-4" />}
                      className="h-8 w-8 px-0"
                    />
                  </div>
                </header>

                <nav className="mb-5 flex border-b border-line" role="tablist">
                  {tabs.map((tab) => {
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex-1 border-b-2 py-2.5 text-body transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                          active
                            ? "border-emphasis bg-white/[0.04] font-semibold text-fg"
                            : "border-transparent text-fg-secondary hover:bg-white/[0.02] hover:text-fg"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </nav>

                <div className="min-h-0 flex-1 overflow-y-auto">
                  {activeTab === "presets" && (
                    <section className="space-y-5">
                      <div className="flex gap-2 overflow-x-auto pb-1">
                        {presets.map((preset) => {
                          const active = activePresetId === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => handleApplyPreset(preset.id)}
                              disabled={!isEnabled}
                              className={`min-w-36 rounded-card border px-4 py-3 text-left backdrop-blur-glass transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 disabled:opacity-45 ${
                                active
                                  ? "border-sky-400/40 bg-sky-500/15 text-fg shadow-glow"
                                  : "border-line bg-surface-content/60 text-fg-secondary hover:border-line-strong hover:bg-surface-content hover:text-fg"
                              }`}
                            >
                              <span className="block text-body font-semibold">{preset.name}</span>
                              <span className="mt-1 block text-caption text-fg-tertiary">
                                Reverb {Math.round(preset.reverb * 100)}% / Width{" "}
                                {preset.stereoWidth.toFixed(1)}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <Surface
                        level="content"
                        className="border border-line-strong p-4 shadow-raise backdrop-blur-glass"
                      >
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <div>
                            <h3 className="text-subhead font-semibold text-fg">Morph</h3>
                            <p className="text-caption text-fg-tertiary">
                              Blend between the previous preset and the selected target.
                            </p>
                          </div>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={handleABCompare}
                            disabled={!previousPresetId}
                            icon={<GitCompareArrows className="h-3.5 w-3.5" />}
                          >
                            A/B
                          </Button>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.01}
                          value={morphState?.t ?? (activePresetId ? 1 : 0)}
                          onChange={(event) => setMorphT(Number(event.target.value))}
                          disabled={!morphState}
                          className="h-1.5 w-full cursor-pointer rounded-full bg-white/15 accent-emphasis focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 disabled:opacity-45"
                          aria-label="Morph amount"
                        />
                      </Surface>

                      <Surface
                        level="content"
                        className="border border-line-strong p-4 shadow-raise backdrop-blur-glass"
                      >
                        <h3 className="mb-3 text-subhead font-semibold text-fg">User Presets</h3>
                        <div className="mb-3 flex gap-2">
                          <input
                            value={presetName}
                            onChange={(event) => setPresetName(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") handleSavePreset();
                            }}
                            placeholder="Preset name"
                            className="min-w-0 flex-1 rounded-control border border-line bg-surface-base px-3 py-1.5 text-body text-fg outline-none placeholder:text-fg-tertiary focus:border-emphasis/60"
                          />
                          <Button variant="primary" onClick={handleSavePreset}>
                            Save
                          </Button>
                        </div>
                        <div className="space-y-1">
                          {savedPresets.length === 0 ? (
                            <p className="py-4 text-center text-body text-fg-tertiary">
                              No saved presets yet.
                            </p>
                          ) : (
                            savedPresets.map((preset) => (
                              <ListRow
                                key={preset.id}
                                title={preset.name}
                                onClick={() => loadPreset(preset.id)}
                                trailing={
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    onClick={() => deletePreset(preset.id)}
                                    aria-label={`Delete ${preset.name}`}
                                    icon={<Trash2 className="h-3.5 w-3.5" />}
                                    className="h-7 w-7 px-0"
                                  />
                                }
                              />
                            ))
                          )}
                        </div>
                      </Surface>
                    </section>
                  )}

                  {activeTab === "scenes" && (
                    <section className="space-y-4">
                      <div className="flex gap-2">
                        <Button
                          variant="secondary"
                          className="flex-1"
                          onClick={randomize}
                          disabled={!isEnabled}
                          icon={<Shuffle className="h-4 w-4" />}
                        >
                          随机场景
                        </Button>
                        <Button
                          variant="secondary"
                          className="flex-1"
                          onClick={shuffleIntensity}
                          disabled={!isEnabled}
                          icon={<Sparkles className="h-4 w-4" />}
                        >
                          Shuffle intensity
                        </Button>
                        <Button variant="ghost" onClick={clearScene}>
                          Clear
                        </Button>
                      </div>

                      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                        {EFFECT_SCENES.map((scene) => {
                          const active = activeScene === scene.id;
                          return (
                            <button
                              key={scene.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => applyScene(scene.id)}
                              disabled={!isEnabled}
                              className={`rounded-card border p-4 text-left backdrop-blur-glass transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 disabled:opacity-45 ${
                                active
                                  ? "border-sky-400/40 border-l-2 border-l-info bg-sky-500/12 shadow-raise"
                                  : "border-line bg-surface-content/60 hover:border-line-strong hover:bg-surface-content"
                              }`}
                            >
                              <span className="text-caption font-medium text-fg-tertiary">
                                {scene.icon}
                              </span>
                              <span className="mt-1.5 block text-subhead font-semibold text-fg">
                                {scene.nameZh}
                              </span>
                              <span className="mt-1 block text-caption leading-relaxed text-fg-secondary">
                                {scene.description}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {activeTab === "effects" && (
                    <section className="space-y-3">
                      {visibleEffects.map((effect) => {
                        const Icon = effectIcons[effect.id] ?? Activity;
                        return (
                          <Surface
                            key={effect.id}
                            level="content"
                            className={`border p-4 backdrop-blur-glass transition-all ${
                              effect.enabled ? "border-emerald-400/30 shadow-raise" : "border-line"
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                aria-pressed={effect.enabled}
                                onClick={() => toggleEffect(effect.id)}
                                disabled={!isEnabled}
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-control border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 disabled:opacity-45 ${
                                  effect.enabled
                                    ? "border-emerald-400/40 bg-emerald-500/15 text-success shadow-glow"
                                    : "border-line bg-surface-base text-fg-tertiary hover:text-fg"
                                }`}
                                aria-label={`${effect.enabled ? "Disable" : "Enable"} ${effect.name}`}
                              >
                                <Icon className="h-4 w-4" />
                              </button>
                              <div className="min-w-0 flex-1">
                                <h3 className="text-body font-semibold text-fg">{effect.name}</h3>
                                <p className="truncate text-caption text-fg-tertiary">
                                  {effect.description}
                                </p>
                              </div>
                              <span
                                className={`w-12 text-right font-mono text-caption tabular-nums ${
                                  effect.enabled
                                    ? "font-semibold text-success"
                                    : "text-fg-secondary"
                                }`}
                              >
                                {Math.round(effect.intensity * 100)}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={1}
                              step={0.01}
                              value={draftIntensities[effect.id] ?? effect.intensity}
                              onChange={(event) =>
                                handleIntensityChange(effect.id, Number(event.target.value))
                              }
                              onPointerUp={() => handleIntensityCommit(effect.id)}
                              onTouchEnd={() => handleIntensityCommit(effect.id)}
                              onBlur={() => handleIntensityCommit(effect.id)}
                              disabled={!isEnabled || !effect.enabled}
                              className="mt-3 h-1.5 w-full cursor-pointer rounded-full bg-white/15 accent-emphasis focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 disabled:opacity-35"
                              aria-label={`${effect.name} intensity`}
                            />
                          </Surface>
                        );
                      })}

                      <Button variant="secondary" className="w-full" onClick={resetAllEffects}>
                        Reset effects
                      </Button>
                    </section>
                  )}
                </div>
              </div>
            </Surface>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
