"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useVisualizationStore } from "@/store/visualizationStore";
import { useStatsAchievementsStore } from "@/store/statsAchievementsStore";
import { X, Save, Trash2 } from "lucide-react";
import { Button, ListRow, Surface } from "@/components/ui/base";
import {
  HANDWRITTEN_FONT_LABELS,
  HANDWRITTEN_PALETTES,
} from "@/components/visualization/effects/handwrittenPalette";

interface VisualizationSettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const SettingSlider = ({
  label,
  value,
  min,
  max,
  step,
  onChange,
  onTrackUsage,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  onTrackUsage?: () => void;
}) => {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-body text-fg-secondary">{label}</label>
        <span className="rounded-control border border-sky-400/25 bg-sky-500/12 px-2 py-0.5 font-mono text-caption tabular-nums text-info">
          {typeof value === "number" ? (Number.isInteger(step) ? value : value.toFixed(1)) : value}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => {
          onChange(parseFloat(e.target.value));
          onTrackUsage?.();
        }}
        className="h-1.5 w-full cursor-pointer rounded-full bg-white/15 accent-emphasis focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60"
      />
    </div>
  );
};

export function VisualizationSettingsPanel({ isOpen, onClose }: VisualizationSettingsPanelProps) {
  const currentEffect = useVisualizationStore((state) => state.currentEffect);
  const effectSettings = useVisualizationStore((state) => state.effectSettings);
  const updateEffectSettings = useVisualizationStore((state) => state.updateEffectSettings);
  const savePreset = useVisualizationStore((state) => state.savePreset);
  const presets = useVisualizationStore((state) => state.presets);
  const loadPreset = useVisualizationStore((state) => state.loadPreset);
  const deletePreset = useVisualizationStore((state) => state.deletePreset);
  const currentPresetId = useVisualizationStore((state) => state.currentPresetId);
  const reportUsage = useStatsAchievementsStore((state) => state.reportProToolsUsage);
  const [presetName, setPresetName] = useState("");
  const [showSaveDialog, setShowSaveDialog] = useState(false);

  if (!isOpen) return null;

  const handleSavePreset = () => {
    if (presetName.trim()) {
      savePreset(presetName.trim());
      reportUsage("save_preset");
      setPresetName("");
      setShowSaveDialog(false);
    }
  };

  const effectLabels: Record<string, string> = {
    orientalLandscape: "青绿千里",
    cinematicOrientalInk: "千里江山",
    cinematicSilkAurora: "流金丝绸",
    spatialMesh: "流光幻境",
    cyberpunkParticles: "粒子网",
    organicFluid: "生命流体",
    auroraWave: "极光幻影",
    spectrumRing: "频谱奇点",
    nebulaField: "星海漫游",
    vinylGroove: "唱片纹",
    cyberMatrix: "赛博矩阵",
    prismPulse: "棱镜脉冲",
    cinematicLyricDrift: "温光浮字",
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, x: 300 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 300 }}
        transition={{ type: "spring", damping: 30, stiffness: 300 }}
        className="absolute bottom-0 right-0 top-0 z-50 w-[340px]"
      >
        <Surface
          level="float"
          as="aside"
          aria-label="可视化设置"
          className="flex h-full w-full flex-col rounded-none border-y-0 border-r-0"
        >
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-line bg-gradient-to-b from-white/[0.04] to-transparent px-5 py-4 backdrop-blur-glass">
            <div className="min-w-0">
              <h2 className="text-title font-semibold text-fg">可视化设置</h2>
              <p className="mt-0.5 truncate text-caption text-info">
                {effectLabels[currentEffect] || currentEffect}
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              aria-label="关闭可视化设置"
              icon={<X className="h-4 w-4" />}
              className="h-8 w-8 shrink-0 px-0"
            />
          </div>

          {/* Scrollable Content */}
          <div className="custom-scrollbar min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
            {/* Effect Params */}
            <div className="space-y-4">
              <h3 className="text-subhead font-semibold text-fg">效果参数</h3>

              {currentEffect === "orientalLandscape" && (
                <div className="space-y-4">
                  <SettingSlider
                    label="丁达尔神光穿透度"
                    value={effectSettings.orientalLandscape?.lightRays ?? 1.0}
                    min={0.0}
                    max={2.5}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("orientalLandscape", { lightRays: v })}
                  />
                  <SettingSlider
                    label="远山呼吸律动感"
                    value={effectSettings.orientalLandscape?.mountainBreath ?? 1.0}
                    min={0.2}
                    max={2.5}
                    step={0.1}
                    onChange={(v) =>
                      updateEffectSettings("orientalLandscape", { mountainBreath: v })
                    }
                  />
                  <SettingSlider
                    label="水镜涟漪灵敏度"
                    value={effectSettings.orientalLandscape?.waterRipple ?? 1.0}
                    min={0.0}
                    max={2.5}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("orientalLandscape", { waterRipple: v })}
                  />
                  <SettingSlider
                    label="锦绫金丝辉光"
                    value={effectSettings.orientalLandscape?.goldGlow ?? 1.2}
                    min={0.2}
                    max={2.5}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("orientalLandscape", { goldGlow: v })}
                  />
                  <SettingSlider
                    label="电影胶片暗角"
                    value={effectSettings.orientalLandscape?.filmVignette ?? 0.65}
                    min={0.0}
                    max={1.0}
                    step={0.05}
                    onChange={(v) => updateEffectSettings("orientalLandscape", { filmVignette: v })}
                  />
                </div>
              )}

              {currentEffect === "cinematicOrientalInk" && (
                <div className="space-y-4">
                  <SettingSlider
                    label="丁达尔体积光强度"
                    value={effectSettings.cinematicOrientalInk?.godraysIntensity ?? 1.2}
                    min={0.0}
                    max={2.5}
                    step={0.1}
                    onChange={(v) =>
                      updateEffectSettings("cinematicOrientalInk", { godraysIntensity: v })
                    }
                  />
                  <SettingSlider
                    label="金箔微粒密度"
                    value={effectSettings.cinematicOrientalInk?.particleCount ?? 450}
                    min={100}
                    max={900}
                    step={50}
                    onChange={(v) =>
                      updateEffectSettings("cinematicOrientalInk", { particleCount: v })
                    }
                  />
                  <SettingSlider
                    label="水墨流动速率"
                    value={effectSettings.cinematicOrientalInk?.inkFlowSpeed ?? 1.0}
                    min={0.2}
                    max={3.0}
                    step={0.1}
                    onChange={(v) =>
                      updateEffectSettings("cinematicOrientalInk", { inkFlowSpeed: v })
                    }
                  />
                  <SettingSlider
                    label="电影呼吸暗角"
                    value={effectSettings.cinematicOrientalInk?.filmVignette ?? 0.65}
                    min={0.0}
                    max={1.0}
                    step={0.05}
                    onChange={(v) =>
                      updateEffectSettings("cinematicOrientalInk", { filmVignette: v })
                    }
                  />
                  <SettingSlider
                    label="东方调色方案 (0青绿 1水墨 2暮霞)"
                    value={effectSettings.cinematicOrientalInk?.colorScheme ?? 0}
                    min={0}
                    max={2}
                    step={1}
                    onChange={(v) =>
                      updateEffectSettings("cinematicOrientalInk", { colorScheme: v })
                    }
                  />
                </div>
              )}

              {currentEffect === "cinematicSilkAurora" && (
                <div className="space-y-4">
                  <SettingSlider
                    label="丝绸流体层数"
                    value={effectSettings.cinematicSilkAurora?.silkCount ?? 6}
                    min={3}
                    max={8}
                    step={1}
                    onChange={(v) => updateEffectSettings("cinematicSilkAurora", { silkCount: v })}
                  />
                  <SettingSlider
                    label="流体涌动速率"
                    value={effectSettings.cinematicSilkAurora?.flowSpeed ?? 1.0}
                    min={0.2}
                    max={2.5}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("cinematicSilkAurora", { flowSpeed: v })}
                  />
                  <SettingSlider
                    label="次表面辉光强度"
                    value={effectSettings.cinematicSilkAurora?.glowIntensity ?? 1.2}
                    min={0.5}
                    max={2.2}
                    step={0.1}
                    onChange={(v) =>
                      updateEffectSettings("cinematicSilkAurora", { glowIntensity: v })
                    }
                  />
                  <SettingSlider
                    label="大光圈光斑密度"
                    value={effectSettings.cinematicSilkAurora?.bokehDensity ?? 1.0}
                    min={0.3}
                    max={2.0}
                    step={0.1}
                    onChange={(v) =>
                      updateEffectSettings("cinematicSilkAurora", { bokehDensity: v })
                    }
                  />
                  <SettingSlider
                    label="逸散流萤微火数量"
                    value={effectSettings.cinematicSilkAurora?.firefliesCount ?? 25}
                    min={10}
                    max={50}
                    step={5}
                    onChange={(v) =>
                      updateEffectSettings("cinematicSilkAurora", { firefliesCount: v })
                    }
                  />
                  <SettingSlider
                    label="电影体积光束强度"
                    value={effectSettings.cinematicSilkAurora?.godRaysIntensity ?? 1.0}
                    min={0.0}
                    max={2.0}
                    step={0.1}
                    onChange={(v) =>
                      updateEffectSettings("cinematicSilkAurora", { godRaysIntensity: v })
                    }
                  />
                  <SettingSlider
                    label="3D 空间纵深跨度"
                    value={effectSettings.cinematicSilkAurora?.spatialDepth ?? 1.2}
                    min={0.5}
                    max={2.5}
                    step={0.1}
                    onChange={(v) =>
                      updateEffectSettings("cinematicSilkAurora", { spatialDepth: v })
                    }
                  />
                  <SettingSlider
                    label="宽银幕变形耀斑"
                    value={effectSettings.cinematicSilkAurora?.anamorphicFlare ?? 1.0}
                    min={0.0}
                    max={2.5}
                    step={0.1}
                    onChange={(v) =>
                      updateEffectSettings("cinematicSilkAurora", { anamorphicFlare: v })
                    }
                  />
                </div>
              )}

              {currentEffect === "spatialMesh" && (
                <div className="space-y-4">
                  <SettingSlider
                    label="流体模糊强度"
                    value={effectSettings.spatialMesh.blurIntensity}
                    min={10}
                    max={200}
                    step={5}
                    onChange={(v) => updateEffectSettings("spatialMesh", { blurIntensity: v })}
                    onTrackUsage={() => reportUsage("visualizer_config")}
                  />
                  <SettingSlider
                    label="呼吸速度"
                    value={effectSettings.spatialMesh.speed}
                    min={0.1}
                    max={3.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("spatialMesh", { speed: v })}
                    onTrackUsage={() => reportUsage("visualizer_config")}
                  />
                  <SettingSlider
                    label="色彩强度"
                    value={effectSettings.spatialMesh.colorIntensity}
                    min={0.1}
                    max={2.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("spatialMesh", { colorIntensity: v })}
                    onTrackUsage={() => reportUsage("visualizer_config")}
                  />
                </div>
              )}

              {currentEffect === "cyberpunkParticles" && (
                <div className="space-y-4">
                  <SettingSlider
                    label="星尘微粒数量"
                    value={effectSettings.cyberpunkParticles.particleCount}
                    min={200}
                    max={1800}
                    step={50}
                    onChange={(v) =>
                      updateEffectSettings("cyberpunkParticles", { particleCount: v })
                    }
                  />
                  <SettingSlider
                    label="粒子大小"
                    value={effectSettings.cyberpunkParticles.particleSize}
                    min={0.5}
                    max={6.0}
                    step={0.2}
                    onChange={(v) =>
                      updateEffectSettings("cyberpunkParticles", { particleSize: v })
                    }
                  />
                  <SettingSlider
                    label="星系演化速度"
                    value={effectSettings.cyberpunkParticles.speed}
                    min={0.2}
                    max={4.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("cyberpunkParticles", { speed: v })}
                  />
                  <SettingSlider
                    label="引力透镜强度"
                    value={effectSettings.cyberpunkParticles.gravityLens ?? 1.0}
                    min={0.1}
                    max={3.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("cyberpunkParticles", { gravityLens: v })}
                  />
                  <SettingSlider
                    label="动作电位流光速度"
                    value={effectSettings.cyberpunkParticles.pulseSpeed ?? 1.2}
                    min={0.2}
                    max={3.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("cyberpunkParticles", { pulseSpeed: v })}
                  />
                  <SettingSlider
                    label="吸积盘自转率"
                    value={effectSettings.cyberpunkParticles.accretionSpin ?? 1.0}
                    min={0.2}
                    max={3.0}
                    step={0.1}
                    onChange={(v) =>
                      updateEffectSettings("cyberpunkParticles", { accretionSpin: v })
                    }
                  />
                  <SettingSlider
                    label="焦外散景光斑强度"
                    value={effectSettings.cyberpunkParticles.bokehAmount ?? 1.0}
                    min={0.0}
                    max={2.5}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("cyberpunkParticles", { bokehAmount: v })}
                  />
                  <SettingSlider
                    label="辉光强度"
                    value={effectSettings.cyberpunkParticles.glowIntensity}
                    min={0.0}
                    max={3.0}
                    step={0.1}
                    onChange={(v) =>
                      updateEffectSettings("cyberpunkParticles", { glowIntensity: v })
                    }
                  />
                </div>
              )}

              {currentEffect === "organicFluid" && (
                <div className="space-y-4">
                  <SettingSlider
                    label="形态复杂度"
                    value={effectSettings.organicFluid.complexity}
                    min={0.1}
                    max={3.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("organicFluid", { complexity: v })}
                  />
                  <SettingSlider
                    label="演化速度"
                    value={effectSettings.organicFluid.speed}
                    min={0.1}
                    max={3.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("organicFluid", { speed: v })}
                  />
                  <SettingSlider
                    label="色彩偏移"
                    value={effectSettings.organicFluid.colorShift}
                    min={0.0}
                    max={1.0}
                    step={0.05}
                    onChange={(v) => updateEffectSettings("organicFluid", { colorShift: v })}
                  />
                </div>
              )}

              {currentEffect === "auroraWave" && (
                <div className="space-y-4">
                  <SettingSlider
                    label="流动速度"
                    value={effectSettings.auroraWave.speed}
                    min={0.1}
                    max={3.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("auroraWave", { speed: v })}
                  />
                  <SettingSlider
                    label="色彩强度"
                    value={effectSettings.auroraWave.colorIntensity}
                    min={0.2}
                    max={2.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("auroraWave", { colorIntensity: v })}
                  />
                  <SettingSlider
                    label="核心复杂度"
                    value={effectSettings.auroraWave.coreComplexity}
                    min={0.1}
                    max={3.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("auroraWave", { coreComplexity: v })}
                  />
                  <SettingSlider
                    label="镜头光晕"
                    value={effectSettings.auroraWave.flareAmount}
                    min={0.0}
                    max={3.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("auroraWave", { flareAmount: v })}
                  />
                  <SettingSlider
                    label="界面细节"
                    value={effectSettings.auroraWave.hudDetail}
                    min={0.0}
                    max={2.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("auroraWave", { hudDetail: v })}
                  />
                </div>
              )}
              {currentEffect === "spectrumRing" && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-body text-fg-secondary">光环形态</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { v: 0, label: "棱镜" },
                        { v: 1, label: "星尘" },
                        { v: 2, label: "液态" },
                      ].map((m) => {
                        const active = effectSettings.spectrumRing.haloStyle === m.v;
                        return (
                          <button
                            key={m.v}
                            type="button"
                            aria-pressed={active}
                            onClick={() => updateEffectSettings("spectrumRing", { haloStyle: m.v })}
                            className={`rounded-control border py-2 text-caption transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                              active
                                ? "border-sky-400/40 bg-sky-500/15 font-semibold text-info shadow-glow"
                                : "border-line bg-transparent text-fg-secondary hover:border-line-strong hover:bg-surface-content hover:text-fg"
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <SettingSlider
                    label="光环层数"
                    value={effectSettings.spectrumRing.ringCount}
                    min={1}
                    max={5}
                    step={1}
                    onChange={(v) => updateEffectSettings("spectrumRing", { ringCount: v })}
                  />
                  <SettingSlider
                    label="旋转速度"
                    value={effectSettings.spectrumRing.rotationSpeed}
                    min={0.1}
                    max={3.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("spectrumRing", { rotationSpeed: v })}
                  />
                  <SettingSlider
                    label="频率条宽"
                    value={effectSettings.spectrumRing.barWidth}
                    min={1.0}
                    max={8.0}
                    step={0.5}
                    onChange={(v) => updateEffectSettings("spectrumRing", { barWidth: v })}
                  />
                  <SettingSlider
                    label="镜头光晕"
                    value={effectSettings.spectrumRing.flareAmount}
                    min={0.0}
                    max={3.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("spectrumRing", { flareAmount: v })}
                  />
                  <SettingSlider
                    label="色差强度"
                    value={effectSettings.spectrumRing.chromaticIntensity}
                    min={0.0}
                    max={3.0}
                    step={0.1}
                    onChange={(v) =>
                      updateEffectSettings("spectrumRing", { chromaticIntensity: v })
                    }
                  />
                  <SettingSlider
                    label="界面细节"
                    value={effectSettings.spectrumRing.hudDetail}
                    min={0.0}
                    max={2.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("spectrumRing", { hudDetail: v })}
                  />
                  <div className="space-y-2">
                    <label className="text-body text-fg-secondary">配色方案</label>
                    <div className="flex gap-2">
                      {[
                        { v: 0, label: "彩虹" },
                        { v: 1, label: "冰蓝" },
                      ].map((m) => {
                        const active = effectSettings.spectrumRing.colorMode === m.v;
                        return (
                          <button
                            key={m.v}
                            type="button"
                            aria-pressed={active}
                            onClick={() => updateEffectSettings("spectrumRing", { colorMode: m.v })}
                            className={`flex-1 rounded-control border py-1.5 text-caption transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                              active
                                ? "border-sky-400/40 bg-sky-500/15 font-semibold text-info shadow-glow"
                                : "border-line bg-transparent text-fg-secondary hover:border-line-strong hover:bg-surface-content hover:text-fg"
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {currentEffect === "nebulaField" && (
                <div className="space-y-4">
                  <SettingSlider
                    label="星星数量"
                    value={effectSettings.nebulaField.starCount}
                    min={200}
                    max={1500}
                    step={50}
                    onChange={(v) => updateEffectSettings("nebulaField", { starCount: v })}
                  />
                  <SettingSlider
                    label="星云强度"
                    value={effectSettings.nebulaField.nebulaIntensity}
                    min={0.2}
                    max={2.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("nebulaField", { nebulaIntensity: v })}
                  />
                  <SettingSlider
                    label="漂移速度"
                    value={effectSettings.nebulaField.speed}
                    min={0.1}
                    max={3.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("nebulaField", { speed: v })}
                  />
                  <SettingSlider
                    label="深度感"
                    value={effectSettings.nebulaField.depth}
                    min={0.5}
                    max={3.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("nebulaField", { depth: v })}
                  />
                  <SettingSlider
                    label="镜头光晕"
                    value={effectSettings.nebulaField.flareAmount}
                    min={0.0}
                    max={3.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("nebulaField", { flareAmount: v })}
                  />
                  <SettingSlider
                    label="界面细节"
                    value={effectSettings.nebulaField.hudDetail}
                    min={0.0}
                    max={2.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("nebulaField", { hudDetail: v })}
                  />
                </div>
              )}

              {currentEffect === "vinylGroove" && (
                <div className="space-y-4">
                  <SettingSlider
                    label="旋转速度"
                    value={effectSettings.vinylGroove.spinSpeed}
                    min={0.1}
                    max={3.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("vinylGroove", { spinSpeed: v })}
                  />
                  <SettingSlider
                    label="核心形变"
                    value={effectSettings.vinylGroove.grooveIntensity}
                    min={0.2}
                    max={3.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("vinylGroove", { grooveIntensity: v })}
                  />
                  <SettingSlider
                    label="光学效果"
                    value={effectSettings.vinylGroove.opticalComplexity}
                    min={0.0}
                    max={2.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("vinylGroove", { opticalComplexity: v })}
                  />
                  <SettingSlider
                    label="色差强度"
                    value={effectSettings.vinylGroove.chromaticIntensity}
                    min={0.0}
                    max={3.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("vinylGroove", { chromaticIntensity: v })}
                  />
                  <SettingSlider
                    label="整体发光"
                    value={effectSettings.vinylGroove.glowAmount}
                    min={0.0}
                    max={2.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("vinylGroove", { glowAmount: v })}
                  />
                </div>
              )}

              {currentEffect === "cyberMatrix" && (
                <div className="space-y-4">
                  <SettingSlider
                    label="下落速度"
                    value={effectSettings.cyberMatrix.speed}
                    min={0.1}
                    max={3.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("cyberMatrix", { speed: v })}
                  />
                  <SettingSlider
                    label="矩阵密度"
                    value={effectSettings.cyberMatrix.density}
                    min={0.2}
                    max={3.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("cyberMatrix", { density: v })}
                  />
                </div>
              )}

              {currentEffect === "prismPulse" && (
                <div className="space-y-4">
                  <SettingSlider
                    label="几何复杂度"
                    value={effectSettings.prismPulse.complexity}
                    min={3}
                    max={12}
                    step={1}
                    onChange={(v) => updateEffectSettings("prismPulse", { complexity: v })}
                    onTrackUsage={() => reportUsage("visualizer_config")}
                  />
                  <SettingSlider
                    label="折射强度"
                    value={effectSettings.prismPulse.refraction}
                    min={0.0}
                    max={2.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("prismPulse", { refraction: v })}
                    onTrackUsage={() => reportUsage("visualizer_config")}
                  />
                  <SettingSlider
                    label="色彩漂移"
                    value={effectSettings.prismPulse.drift}
                    min={0.0}
                    max={2.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("prismPulse", { drift: v })}
                    onTrackUsage={() => reportUsage("visualizer_config")}
                  />
                  <SettingSlider
                    label="变换速度"
                    value={effectSettings.prismPulse.speed}
                    min={0.1}
                    max={3.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("prismPulse", { speed: v })}
                    onTrackUsage={() => reportUsage("visualizer_config")}
                  />
                </div>
              )}

              {currentEffect === "cinematicLyricDrift" && effectSettings.cinematicLyricDrift && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-body text-fg-secondary">字体风格</label>
                      <span className="rounded-control border border-line bg-surface-content px-2 py-0.5 font-mono text-caption text-fg-secondary">
                        {HANDWRITTEN_FONT_LABELS[
                          Math.round(effectSettings.cinematicLyricDrift.fontStyle || 0)
                        ] || HANDWRITTEN_FONT_LABELS[0]}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={3}
                      step={1}
                      aria-label="字体风格"
                      value={effectSettings.cinematicLyricDrift.fontStyle || 0}
                      onChange={(e) =>
                        updateEffectSettings("cinematicLyricDrift", {
                          fontStyle: parseInt(e.target.value, 10),
                        })
                      }
                      className="h-1.5 w-full cursor-pointer rounded-full bg-white/15 accent-emphasis focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-body text-fg-secondary">色彩风格</label>
                      <span className="rounded-control border border-line bg-surface-content px-2 py-0.5 font-mono text-caption text-fg-tertiary">
                        {HANDWRITTEN_PALETTES[
                          Math.round(effectSettings.cinematicLyricDrift.colorScheme || 0)
                        ]?.name || HANDWRITTEN_PALETTES[0]?.name}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={4}
                      step={1}
                      aria-label="色彩风格"
                      value={effectSettings.cinematicLyricDrift.colorScheme || 0}
                      onChange={(e) =>
                        updateEffectSettings("cinematicLyricDrift", {
                          colorScheme: parseInt(e.target.value, 10),
                        })
                      }
                      className="h-1.5 w-full cursor-pointer rounded-full bg-white/15 accent-emphasis focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60"
                    />
                  </div>

                  <SettingSlider
                    label="主镜头歌词字号"
                    value={effectSettings.cinematicLyricDrift.heroFontSize ?? 54}
                    min={36}
                    max={72}
                    step={2}
                    onChange={(v) =>
                      updateEffectSettings("cinematicLyricDrift", { heroFontSize: v })
                    }
                  />
                  <SettingSlider
                    label="落笔墨光 / 字缘光晕"
                    value={effectSettings.cinematicLyricDrift.shimmerFeather ?? 50}
                    min={20}
                    max={100}
                    step={5}
                    onChange={(v) =>
                      updateEffectSettings("cinematicLyricDrift", { shimmerFeather: v })
                    }
                  />
                  <SettingSlider
                    label="镜头与灯光运动速度"
                    value={effectSettings.cinematicLyricDrift.fluidSpeed ?? 0.8}
                    min={0.2}
                    max={2.0}
                    step={0.1}
                    onChange={(v) => updateEffectSettings("cinematicLyricDrift", { fluidSpeed: v })}
                  />
                  <SettingSlider
                    label="阳光与纸面光强"
                    value={effectSettings.cinematicLyricDrift.ambientGlowIntensity ?? 0.9}
                    min={0.2}
                    max={1.5}
                    step={0.1}
                    onChange={(v) =>
                      updateEffectSettings("cinematicLyricDrift", { ambientGlowIntensity: v })
                    }
                  />
                  <SettingSlider
                    label="胶片颗粒强度"
                    value={effectSettings.cinematicLyricDrift.filmGrain ?? 0.15}
                    min={0.0}
                    max={0.5}
                    step={0.02}
                    onChange={(v) => updateEffectSettings("cinematicLyricDrift", { filmGrain: v })}
                  />
                  <SettingSlider
                    label="暗角强度"
                    value={effectSettings.cinematicLyricDrift.vignetteStrength ?? 0.65}
                    min={0.0}
                    max={1.0}
                    step={0.05}
                    onChange={(v) =>
                      updateEffectSettings("cinematicLyricDrift", { vignetteStrength: v })
                    }
                  />
                </div>
              )}
            </div>

            {/* Presets */}
            <div className="space-y-4 border-t border-line pt-5">
              <h3 className="text-subhead font-semibold text-fg">预设管理</h3>

              <Button
                variant="secondary"
                className="w-full"
                icon={<Save className="h-4 w-4" />}
                onClick={() => setShowSaveDialog(!showSaveDialog)}
              >
                保存当前设置
              </Button>

              {showSaveDialog && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  className="space-y-2 overflow-hidden"
                >
                  <input
                    type="text"
                    placeholder="输入预设名称"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleSavePreset();
                    }}
                    className="w-full rounded-control border border-line bg-surface-content px-3 py-2 text-body text-fg placeholder:text-fg-tertiary focus:border-emphasis/60 focus:outline-none"
                  />
                  <div className="flex gap-2">
                    <Button variant="primary" className="flex-1" onClick={handleSavePreset}>
                      保存
                    </Button>
                    <Button variant="ghost" onClick={() => setShowSaveDialog(false)}>
                      取消
                    </Button>
                  </div>
                </motion.div>
              )}

              {presets.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-caption text-fg-tertiary">已保存的预设</h4>
                  <Surface
                    level="content"
                    className="divide-y divide-line border border-line-strong p-1 shadow-raise backdrop-blur-glass"
                  >
                    {presets.map((preset) => (
                      <ListRow
                        key={preset.id}
                        title={preset.name}
                        active={currentPresetId === preset.id}
                        onClick={() => loadPreset(preset.id)}
                        trailing={
                          <Button
                            variant="danger"
                            size="sm"
                            icon={<Trash2 className="h-3.5 w-3.5" />}
                            aria-label={`删除预设 ${preset.name}`}
                            onClick={() => deletePreset(preset.id)}
                            className="h-7 w-7 px-0"
                          />
                        }
                      />
                    ))}
                  </Surface>
                </div>
              )}
            </div>
          </div>
        </Surface>
      </motion.div>
    </AnimatePresence>
  );
}
