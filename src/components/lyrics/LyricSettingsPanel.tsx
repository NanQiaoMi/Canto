"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { useShallow } from "zustand/react/shallow";
import {
  useLyricSettingsStore,
  LyricAlignment,
  LyricFontFamily,
  LyricAnimationType,
  lyricPresets,
} from "@/store/lyricSettingsStore";
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  Sparkles,
  Type,
  Languages,
  RotateCcw,
  Palette,
  Film,
  BookOpen,
  Mic2,
  Check,
} from "lucide-react";
import { Button } from "@/components/ui/base";
import { useBilingualLyricParser } from "@/hooks/useBilingualLyricParser";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { lyricFontClass } from "@/lib/lyrics/lyricLayout";
import { usePlayerStore } from "@/store/playerStore";
import { GlassPanel } from "@/components/shared/Glass/GlassPanel";
import { LYRIC_READABILITY_PRESETS, LyricReadabilityPreset } from "@/lib/lyrics/readabilityPresets";

interface LyricSettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

type SettingsTab = "presets" | "typography" | "bilingual" | "effects";

/** 过渡动画、动画速率、律动强度还没接到歌词上，调了没有效果；接好后改成 true 即可恢复入口。 */
const MOTION_CONTROLS_READY = false;

const CARD = "p-3.5 rounded-card bg-white/[0.05] border border-line";
const HEADING = "text-caption font-semibold text-fg-secondary";
const VALUE = "tabular-nums font-semibold text-fg";
const SLIDER = "w-full h-1.5 bg-white/15 rounded-full appearance-none cursor-pointer accent-white";
const optionClass = (selected: boolean) =>
  selected
    ? "bg-white/15 border-white/60 text-fg"
    : "bg-white/[0.05] border-line text-fg-secondary hover:bg-white/10 hover:text-fg";

function SettingSwitch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
        checked ? "bg-emphasis" : "bg-white/15"
      }`}
    >
      <span
        className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full transition-transform ${
          checked ? "translate-x-6 bg-surface-base" : "bg-white"
        }`}
      />
    </button>
  );
}

/** 用正在播放的歌词预览；没有歌词时用歌名和歌手 */
function LyricPreview() {
  const currentSong = usePlayerStore((state) => state.currentSong);
  const settings = useLyricSettingsStore(
    useShallow((state) => ({
      showTranslation: state.showTranslation,
      fontSize: state.fontSize,
      lineHeight: state.lineHeight,
      fontFamily: state.fontFamily,
      fontWeight: state.fontWeight,
      alignment: state.alignment,
      currentLineColor: state.currentLineColor,
      inactiveLineColor: state.inactiveLineColor,
      translationColor: state.translationColor,
      textShadow: state.textShadow
        ? `0 0 ${state.textShadowBlur}px ${state.textShadowColor}`
        : "none",
      textStroke: state.textStroke ? `${state.textStrokeWidth}px ${state.textStrokeColor}` : "none",
    }))
  );
  const { lyrics, getCurrentLyricIndex } = useBilingualLyricParser(
    currentSong?.lyrics,
    currentSong?.translationLyrics,
    currentSong?.transliterationLyrics
  );
  const index = usePlaybackClock((state) => Math.max(0, getCurrentLyricIndex(state.currentTime)));

  const current = lyrics.merged[index];
  const previous = lyrics.merged[index - 1]?.original;
  const next = current ? lyrics.merged[index + 1]?.original : currentSong?.artist;
  const sideStyle = {
    color: settings.inactiveLineColor,
    fontSize: Math.max(12, Math.round(settings.fontSize * 0.85)),
  };

  return (
    <div
      data-lyric-preview
      className={`flex min-h-28 flex-col justify-center rounded-card border border-line bg-black/30 p-4 ${lyricFontClass(settings.fontFamily)}`}
      style={{ textAlign: settings.alignment, lineHeight: settings.lineHeight }}
    >
      {previous && <p style={sideStyle}>{previous}</p>}
      <p
        style={{
          color: settings.currentLineColor,
          fontSize: settings.fontSize,
          fontWeight: settings.fontWeight,
          textShadow: settings.textShadow,
          WebkitTextStroke: settings.textStroke,
        }}
      >
        {current?.original || currentSong?.title || "播放一首歌即可预览"}
      </p>
      {settings.showTranslation && current?.translation && (
        <p className="text-caption" style={{ color: settings.translationColor }}>
          {current.translation}
        </p>
      )}
      {next && <p style={sideStyle}>{next}</p>}
    </div>
  );
}

export const LyricSettingsPanel: React.FC<LyricSettingsPanelProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>("presets");
  const [activeReadablePreset, setActiveReadablePreset] = useState<string | null>(null);

  const showTranslation = useLyricSettingsStore((state) => state.showTranslation);
  const showTransliteration = useLyricSettingsStore((state) => state.showTransliteration);
  const fontSize = useLyricSettingsStore((state) => state.fontSize);
  const lineHeight = useLyricSettingsStore((state) => state.lineHeight);
  const fontFamily = useLyricSettingsStore((state) => state.fontFamily);
  const fontWeight = useLyricSettingsStore((state) => state.fontWeight);
  const alignment = useLyricSettingsStore((state) => state.alignment);
  const animationType = useLyricSettingsStore((state) => state.animationType);
  const animationSpeed = useLyricSettingsStore((state) => state.animationSpeed);
  const animationIntensity = useLyricSettingsStore((state) => state.animationIntensity);
  const currentLineColor = useLyricSettingsStore((state) => state.currentLineColor);
  const inactiveLineColor = useLyricSettingsStore((state) => state.inactiveLineColor);
  const translationColor = useLyricSettingsStore((state) => state.translationColor);
  const textShadow = useLyricSettingsStore((state) => state.textShadow);
  const textShadowBlur = useLyricSettingsStore((state) => state.textShadowBlur);
  const textStroke = useLyricSettingsStore((state) => state.textStroke);
  const textStrokeWidth = useLyricSettingsStore((state) => state.textStrokeWidth);
  const setShowTranslation = useLyricSettingsStore((state) => state.setShowTranslation);
  const setShowTransliteration = useLyricSettingsStore((state) => state.setShowTransliteration);
  const setFontSize = useLyricSettingsStore((state) => state.setFontSize);
  const setLineHeight = useLyricSettingsStore((state) => state.setLineHeight);
  const setFontFamily = useLyricSettingsStore((state) => state.setFontFamily);
  const setFontWeight = useLyricSettingsStore((state) => state.setFontWeight);
  const setOpacity = useLyricSettingsStore((state) => state.setOpacity);
  const setAlignment = useLyricSettingsStore((state) => state.setAlignment);
  const setAnimationType = useLyricSettingsStore((state) => state.setAnimationType);
  const setAnimationSpeed = useLyricSettingsStore((state) => state.setAnimationSpeed);
  const setAnimationIntensity = useLyricSettingsStore((state) => state.setAnimationIntensity);
  const setCurrentLineColor = useLyricSettingsStore((state) => state.setCurrentLineColor);
  const setInactiveLineColor = useLyricSettingsStore((state) => state.setInactiveLineColor);
  const setTranslationColor = useLyricSettingsStore((state) => state.setTranslationColor);
  const setTextShadow = useLyricSettingsStore((state) => state.setTextShadow);
  const setTextShadowColor = useLyricSettingsStore((state) => state.setTextShadowColor);
  const setTextShadowBlur = useLyricSettingsStore((state) => state.setTextShadowBlur);
  const setTextStroke = useLyricSettingsStore((state) => state.setTextStroke);
  const setTextStrokeWidth = useLyricSettingsStore((state) => state.setTextStrokeWidth);
  const applyPreset = useLyricSettingsStore((state) => state.applyPreset);
  const resetSettings = useLyricSettingsStore((state) => state.resetSettings);

  const alignmentOptions = [
    { value: "left" as LyricAlignment, icon: AlignLeft, label: "左对齐" },
    { value: "center" as LyricAlignment, icon: AlignCenter, label: "居中" },
    { value: "right" as LyricAlignment, icon: AlignRight, label: "右对齐" },
  ];

  const fontOptions = [
    { value: "sans-serif" as LyricFontFamily, label: "无衬线" },
    { value: "serif" as LyricFontFamily, label: "衬线" },
    { value: "cursive" as LyricFontFamily, label: "手写体" },
  ];

  const readablePresetIcons: Record<string, typeof Film> = {
    cinema: Film,
    reading: BookOpen,
    karaoke: Mic2,
  };

  const readablePresetTitles: Record<string, { title: string; desc: string }> = {
    cinema: { title: "影院", desc: "大字，其余句子更暗" },
    reading: { title: "阅读", desc: "行距宽松，显示译文" },
    karaoke: { title: "卡拉OK", desc: "当前句暖黄发光，显示译文" },
  };

  const applyReadablePreset = (preset: LyricReadabilityPreset) => {
    setActiveReadablePreset(preset.id);
    setFontSize(preset.fontSize);
    setLineHeight(preset.lineHeight);
    setFontWeight(preset.weight);
    setOpacity(1);
    setShowTranslation(preset.showTranslation);
    setShowTransliteration(false);
    setCurrentLineColor(preset.id === "karaoke" ? "#fff7ad" : "#ffffff");
    setInactiveLineColor(`rgba(255,255,255,${preset.contrast})`);
    setTranslationColor("rgba(255,255,255,0.82)");
    setTextShadow(preset.glow > 0);
    setTextShadowColor(
      preset.id === "karaoke" ? "rgba(255,210,90,0.35)" : "rgba(255,255,255,0.22)"
    );
    setTextShadowBlur(preset.glow);
  };

  const markCustom = () => setActiveReadablePreset("custom");

  // 快速推荐调色盘
  const quickColors = ["#FFFFFF", "#00F5FF", "#A855F7", "#FFD700", "#FF6B81", "#34C759"];

  return (
    <GlassPanel
      position="right"
      size="md"
      isOpen={isOpen}
      onClose={onClose}
      title="歌词设置"
      className="max-w-full [color-scheme:dark]"
      headerRight={
        <button
          type="button"
          onClick={() => {
            resetSettings();
            setActiveReadablePreset(null);
          }}
          aria-label="恢复默认"
          title="恢复默认"
          className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-fg-secondary hover:text-fg transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      }
    >
      <div className="p-5 space-y-5 text-white">
        <LyricPreview />

        <div className="grid grid-cols-4 p-1 rounded-card bg-white/[0.05] border border-line">
          {[
            { id: "presets", label: "预设", icon: Sparkles },
            { id: "typography", label: "排版", icon: Type },
            { id: "bilingual", label: "双语", icon: Languages },
            { id: "effects", label: "特效", icon: Palette },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as SettingsTab)}
                aria-pressed={isActive}
                className={`relative flex items-center justify-center py-2 rounded-control text-caption font-semibold transition-colors ${
                  isActive ? "text-fg" : "text-fg-tertiary hover:text-fg"
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="activeLyricTabBadge"
                    className="absolute inset-0 bg-white/15 rounded-control"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                )}
                <span className="relative z-10 flex items-center gap-1">
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>

        <div className="space-y-5">
          {/* TAB 1: 预设方案 */}
          {activeTab === "presets" && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-5"
            >
              {/* 阅读情景预设 */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className={HEADING}>阅读方案</h4>
                  {activeReadablePreset === "custom" && (
                    <span className="px-2 py-0.5 rounded-full bg-white/10 text-caption text-fg-tertiary">
                      已自定义
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {LYRIC_READABILITY_PRESETS.map((preset) => {
                    const Icon = readablePresetIcons[preset.id] || Sparkles;
                    const info = readablePresetTitles[preset.id] || {
                      title: preset.name,
                      desc: preset.description,
                    };
                    const isSelected = activeReadablePreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyReadablePreset(preset)}
                        className={`flex items-start gap-3 p-3.5 rounded-card text-left border transition-all duration-200 ${optionClass(
                          isSelected
                        )}`}
                      >
                        <div
                          className={`p-2 rounded-card mt-0.5 ${
                            isSelected
                              ? "bg-emphasis text-emphasis-contrast"
                              : "bg-white/10 text-fg-secondary"
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-bold text-white">{info.title}</span>
                            {isSelected && <Check className="w-4 h-4 text-fg" />}
                          </div>
                          <p className="text-caption text-fg-tertiary mt-0.5 leading-relaxed">
                            {info.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 视觉主题预设 */}
              <div className="space-y-2.5">
                <h4 className={HEADING}>配色风格</h4>
                <div className="grid grid-cols-2 gap-2.5">
                  {lyricPresets.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className="p-3 rounded-card bg-white/[0.05] hover:bg-white/10 border border-line transition-all text-left group"
                    >
                      <div className="flex items-center gap-2 mb-1.5">
                        <div
                          className="w-3.5 h-3.5 rounded-full border border-white/20 transition-transform group-hover:scale-110"
                          style={{
                            backgroundColor: preset.settings.currentLineColor || "#fff",
                            boxShadow: preset.settings.textShadow
                              ? `0 0 10px ${preset.settings.textShadowColor}`
                              : "none",
                          }}
                        />
                        <span className="text-sm font-bold text-white ">{preset.name}</span>
                      </div>
                      <p className="text-caption text-fg-tertiary leading-snug line-clamp-2">
                        {preset.description}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 2: 字体排版 */}
          {activeTab === "typography" && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4"
            >
              {/* 字体大小 */}
              <div className={`${CARD} space-y-2`}>
                <div className="flex justify-between items-center text-caption">
                  <span className="font-semibold text-fg-secondary">字体大小</span>
                  <span className={VALUE}>{fontSize} px</span>
                </div>
                <input
                  type="range"
                  min="12"
                  max="24"
                  value={fontSize}
                  onChange={(e) => {
                    markCustom();
                    setFontSize(parseFloat(e.target.value));
                  }}
                  className={SLIDER}
                />
              </div>

              {/* 行高 */}
              <div className={`${CARD} space-y-2`}>
                <div className="flex justify-between items-center text-caption">
                  <span className="font-semibold text-fg-secondary">行距</span>
                  <span className={VALUE}>{lineHeight.toFixed(1)} x</span>
                </div>
                <input
                  type="range"
                  min="1.0"
                  max="2.0"
                  step="0.1"
                  value={lineHeight}
                  onChange={(e) => {
                    markCustom();
                    setLineHeight(parseFloat(e.target.value));
                  }}
                  className={SLIDER}
                />
              </div>

              {/* 字体粗细 */}
              <div className={`${CARD} space-y-2`}>
                <div className="flex justify-between items-center text-caption">
                  <span className="font-semibold text-fg-secondary">字体粗细</span>
                  <span className={VALUE}>{fontWeight}</span>
                </div>
                <input
                  type="range"
                  min="300"
                  max="900"
                  step="100"
                  value={fontWeight}
                  onChange={(e) => {
                    markCustom();
                    setFontWeight(parseInt(e.target.value));
                  }}
                  className={SLIDER}
                />
              </div>

              {/* 字体 */}
              <div className="space-y-1.5">
                <span className={HEADING}>字体</span>
                <div className="grid grid-cols-3 gap-2">
                  {fontOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setFontFamily(option.value)}
                      className={`p-3 rounded-card border text-center transition-all ${optionClass(
                        fontFamily === option.value
                      )}`}
                    >
                      <div className={`text-subhead font-bold ${lyricFontClass(option.value)}`}>
                        {option.label}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* 对齐方式 */}
              <div className="space-y-1.5">
                <span className={HEADING}>对齐方式</span>
                <div className="grid grid-cols-3 gap-2">
                  {alignmentOptions.map((option) => {
                    const Icon = option.icon;
                    const isSelected = alignment === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setAlignment(option.value)}
                        className={`flex items-center justify-center gap-2 p-2.5 rounded-card border transition-all ${optionClass(
                          isSelected
                        )}`}
                      >
                        <Icon className="w-4 h-4" />
                        <span className="text-caption font-medium">{option.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 3: 双语（与暂未接通的动效） */}
          {activeTab === "bilingual" && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4"
            >
              {/* 双语开关 */}
              <div className="space-y-2">
                {[
                  {
                    label: "显示译文",
                    desc: "歌词带译文时，显示在原文下方",
                    checked: showTranslation,
                    onChange: setShowTranslation,
                  },
                  {
                    label: "显示音译",
                    desc: "歌词带拼音或罗马音时显示",
                    checked: showTransliteration,
                    onChange: setShowTransliteration,
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className={`${CARD} flex items-center justify-between gap-3`}
                  >
                    <div>
                      <div className="text-body font-semibold text-fg">{item.label}</div>
                      <div className="text-caption text-fg-tertiary">{item.desc}</div>
                    </div>
                    <SettingSwitch
                      label={item.label}
                      checked={item.checked}
                      onChange={(checked) => {
                        markCustom();
                        item.onChange(checked);
                      }}
                    />
                  </div>
                ))}
              </div>

              {MOTION_CONTROLS_READY && (
                <>
                  {/* 动画模式 */}
                  <div className="space-y-2">
                    <h4 className={HEADING}>过渡动画模式</h4>
                    <div className="space-y-1.5">
                      {[
                        {
                          value: "fade" as LyricAnimationType,
                          label: "柔和淡入淡出",
                          desc: "平缓自然的透明度渐变",
                        },
                        {
                          value: "scroll" as LyricAnimationType,
                          label: "丝滑平滑滚动",
                          desc: "弹性阻尼流畅滚动居中",
                        },
                        {
                          value: "rhythm" as LyricAnimationType,
                          label: "节拍律动同步",
                          desc: "跟随底鼓与瞬态击打呼吸",
                        },
                      ].map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => setAnimationType(option.value)}
                          className={`w-full flex items-center justify-between p-3 rounded-card border text-left transition-all ${optionClass(
                            animationType === option.value
                          )}`}
                        >
                          <div>
                            <div className="text-caption font-bold">{option.label}</div>
                            <div className="text-caption opacity-40">{option.desc}</div>
                          </div>
                          {animationType === option.value && <Check className="w-4 h-4 text-fg" />}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 动画速度与强度 */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-3 rounded-card bg-white/[0.05] border border-line space-y-1.5">
                      <div className="flex justify-between text-caption">
                        <span className="text-fg-secondary">动画速率</span>
                        <span className={VALUE}>{animationSpeed.toFixed(1)}x</span>
                      </div>
                      <input
                        type="range"
                        min="0.5"
                        max="2.0"
                        step="0.1"
                        value={animationSpeed}
                        onChange={(e) => setAnimationSpeed(parseFloat(e.target.value))}
                        className={SLIDER}
                      />
                    </div>

                    <div className="p-3 rounded-card bg-white/[0.05] border border-line space-y-1.5">
                      <div className="flex justify-between text-caption">
                        <span className="text-fg-secondary">律动强度</span>
                        <span className={VALUE}>{Math.round(animationIntensity * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0.5"
                        max="1.5"
                        step="0.1"
                        value={animationIntensity}
                        onChange={(e) => setAnimationIntensity(parseFloat(e.target.value))}
                        className={SLIDER}
                      />
                    </div>
                  </div>
                </>
              )}
            </motion.div>
          )}

          {/* TAB 4: 发光特效与配色 */}
          {activeTab === "effects" && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4"
            >
              {/* 配色设置 */}
              <div className="space-y-2.5">
                <h4 className={HEADING}>歌词颜色</h4>
                {[
                  { label: "当前句", value: currentLineColor, set: setCurrentLineColor },
                  { label: "其余句", value: inactiveLineColor, set: setInactiveLineColor },
                  { label: "译文", value: translationColor, set: setTranslationColor },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between p-3 rounded-card bg-white/[0.05] border border-line"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="w-6 h-6 rounded-full border border-white/30"
                        style={{ backgroundColor: item.value }}
                      />
                      <span className="text-caption font-bold text-white">{item.label}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      {/* 快速调色盘 */}
                      <div className="flex items-center gap-1">
                        {quickColors.map((color) => (
                          <button
                            key={color}
                            type="button"
                            aria-label={`${item.label}设为 ${color}`}
                            onClick={() => item.set(color)}
                            className="w-4 h-4 rounded-full border border-white/20 hover:scale-125 transition-transform"
                            style={{ backgroundColor: color }}
                          />
                        ))}
                      </div>
                      <input
                        type="color"
                        aria-label={`自选${item.label}颜色`}
                        value={item.value.startsWith("#") ? item.value : "#FFFFFF"}
                        onChange={(e) => item.set(e.target.value)}
                        className="w-6 h-6 rounded-lg cursor-pointer border-0 bg-transparent"
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* 文字发光 (Bloom) */}
              <div className={`${CARD} space-y-3`}>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-caption font-bold text-white">文字发光</div>
                    <div className="text-caption text-fg-tertiary">给当前句加一圈光晕</div>
                  </div>
                  <SettingSwitch label="文字发光" checked={textShadow} onChange={setTextShadow} />
                </div>

                {textShadow && (
                  <div className="pt-2 border-t border-line space-y-2.5">
                    <div className="flex justify-between items-center text-caption">
                      <span className="text-fg-secondary">光晕大小</span>
                      <span className={VALUE}>{textShadowBlur} px</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="50"
                      value={textShadowBlur}
                      onChange={(e) => setTextShadowBlur(parseInt(e.target.value))}
                      className={SLIDER}
                    />
                  </div>
                )}
              </div>

              {/* 文字描边 */}
              <div className={`${CARD} space-y-3`}>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-caption font-bold text-white">文字描边</div>
                    <div className="text-caption text-fg-tertiary">背景杂乱时更容易看清</div>
                  </div>
                  <SettingSwitch label="文字描边" checked={textStroke} onChange={setTextStroke} />
                </div>

                {textStroke && (
                  <div className="pt-2 border-t border-line space-y-2.5">
                    <div className="flex justify-between items-center text-caption">
                      <span className="text-fg-secondary">描边粗细</span>
                      <span className={VALUE}>{textStrokeWidth} px</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="5"
                      step="0.5"
                      value={textStrokeWidth}
                      onChange={(e) => setTextStrokeWidth(parseFloat(e.target.value))}
                      className={SLIDER}
                    />
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </div>

        <Button variant="primary" onClick={onClose} className="h-10 w-full">
          完成
        </Button>
      </div>
    </GlassPanel>
  );
};
