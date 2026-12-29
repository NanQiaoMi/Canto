"use client";

import React, { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  useLyricSettingsStore,
  lyricPresets,
  type LyricAlignment,
  type LyricAnimationType,
  type LyricFontFamily,
} from "@/store/lyricSettingsStore";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { BarSlider, SideSheet, SwitchRow, Word, sheetStyles } from "@/components/paper/SideSheet";
import { useBilingualLyricParser } from "@/hooks/useBilingualLyricParser";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { customLyricColor, lyricFontClass, printedLyricColor } from "@/lib/lyrics/lyricLayout";
import { LYRIC_READABILITY_PRESETS, LyricReadabilityPreset } from "@/lib/lyrics/readabilityPresets";
import { usePlayerStore } from "@/store/playerStore";
import styles from "./LyricSettingsPanel.module.css";

interface LyricSettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

type SettingsTab = "presets" | "typography" | "bilingual" | "effects";

/** 过渡动画、动画速率、律动强度还没接到歌词上，调了没有效果；接好后改成 true 即可恢复入口。 */
const MOTION_CONTROLS_READY = false;

const TABS = [
  ["presets", "方案"],
  ["typography", "排版"],
  ["bilingual", "双语"],
  ["effects", "效果"],
] as const;

const FONTS: [LyricFontFamily, string][] = [
  ["sans-serif", "无衬线"],
  ["serif", "衬线"],
  ["cursive", "手写体"],
];

const ALIGNMENTS: [LyricAlignment, string][] = [
  ["left", "左对齐"],
  ["center", "居中"],
  ["right", "右对齐"],
];

const ANIMATIONS: [LyricAnimationType, string][] = [
  ["fade", "淡入淡出"],
  ["scroll", "平滑滚动"],
  ["rhythm", "跟着节拍"],
];

const READING_COPY: Record<string, { title: string; note: string }> = {
  cinema: { title: "影院", note: "大字，其余句子更暗" },
  reading: { title: "阅读", note: "行距宽松，显示译文" },
  karaoke: { title: "卡拉OK", note: "当前句暖黄发光，显示译文" },
};

/** 白色等于“跟随页面的墨色”，见 customLyricColor */
const FOLLOW_PAGE = "#FFFFFF";
const QUICK_COLORS = ["#00F5FF", "#A855F7", "#FFD700", "#FF6B81", "#34C759"];

/** 用正在播放的歌词预览；没有歌词时用歌名和歌手 */
function LyricPreview() {
  const currentSong = usePlayerStore((state) => state.currentSong);
  const settings = useLyricSettingsStore(
    useShallow((state) => ({
      showTranslation: state.showTranslation,
      showTransliteration: state.showTransliteration,
      fontSize: state.fontSize,
      lineHeight: state.lineHeight,
      fontFamily: state.fontFamily,
      fontWeight: state.fontWeight,
      alignment: state.alignment,
      currentLineColor: printedLyricColor(state.currentLineColor),
      inactiveLineColor: printedLyricColor(state.inactiveLineColor),
      translationColor: printedLyricColor(state.translationColor),
      textShadow:
        state.textShadow && customLyricColor(state.currentLineColor)
          ? `0 0 ${state.textShadowBlur}px ${state.textShadowColor}`
          : undefined,
      textStroke: state.textStroke
        ? `${state.textStrokeWidth}px ${state.textStrokeColor}`
        : undefined,
    }))
  );
  const { lyrics, getCurrentLyricIndex } = useBilingualLyricParser(
    currentSong?.lyrics,
    currentSong?.translationLyrics,
    currentSong?.transliterationLyrics
  );
  const index = usePlaybackClock((state) => Math.max(0, getCurrentLyricIndex(state.currentTime)));

  const current = lyrics.merged[index];
  const next = current ? lyrics.merged[index + 1]?.original : currentSong?.artist;
  const size = settings.fontSize * 1.7;

  return (
    <div
      data-lyric-preview
      className={`${sheetStyles.now} ${styles.preview} ${lyricFontClass(settings.fontFamily)}`}
      style={{
        alignItems: "stretch",
        gap: 4,
        textAlign: settings.alignment,
        lineHeight: settings.lineHeight,
      }}
    >
      <p
        style={{
          color: settings.currentLineColor,
          fontSize: size,
          fontWeight: settings.fontWeight,
          textShadow: settings.textShadow,
          WebkitTextStroke: settings.textStroke,
        }}
      >
        {current?.original || currentSong?.title || "播放一首歌即可预览"}
      </p>
      {settings.showTransliteration && current?.transliteration && <p>{current.transliteration}</p>}
      {settings.showTranslation && current?.translation && (
        <p style={{ color: settings.translationColor }}>{current.translation}</p>
      )}
      {next && (
        <p
          className={settings.inactiveLineColor ? undefined : styles.side}
          style={{ color: settings.inactiveLineColor, fontSize: size * 0.64 }}
        >
          {next}
        </p>
      )}
    </div>
  );
}

function PresetRow({
  title,
  note,
  color,
  selected,
  onSelect,
}: {
  title: string;
  note: string;
  color?: string;
  selected?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={`${sheetStyles.row} ${styles.preset}`}
    >
      {color && <span className={styles.chip} style={{ backgroundColor: color }} />}
      <span className={sheetStyles.text}>
        <b className={sheetStyles.name}>{title}</b>
        <span className={sheetStyles.note}>{note}</span>
      </span>
      {selected && <span className={sheetStyles.meta}>在用</span>}
    </button>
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

  /** 动过任何一项，就不再算是在用那个方案 */
  const custom =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      setActiveReadablePreset(null);
      set(value);
    };

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="歌词"
      width={480}
      footer={
        <>
          <span className="text-soft">改动立即生效</span>
          <Word
            onClick={() => {
              resetSettings();
              setActiveReadablePreset(null);
            }}
          >
            恢复默认
          </Word>
        </>
      }
    >
      <LyricPreview />
      <div className="mt-5 shrink-0">
        <TextTabs label="歌词设置" value={activeTab} options={TABS} onChange={setActiveTab} />
      </div>

      <div className={`${sheetStyles.body} custom-scrollbar pb-4`}>
        {activeTab === "presets" && (
          <>
            <h3 className={sheetStyles.group}>阅读方案</h3>
            {LYRIC_READABILITY_PRESETS.map((preset) => (
              <PresetRow
                key={preset.id}
                title={READING_COPY[preset.id]?.title ?? preset.name}
                note={READING_COPY[preset.id]?.note ?? preset.description}
                selected={activeReadablePreset === preset.id}
                onSelect={() => applyReadablePreset(preset)}
              />
            ))}
            <h3 className={sheetStyles.group}>配色</h3>
            {lyricPresets.map((preset) => (
              <PresetRow
                key={preset.name}
                title={preset.name}
                note={preset.description}
                color={customLyricColor(preset.settings.currentLineColor) ?? "rgb(var(--c-ink))"}
                onSelect={() => {
                  setActiveReadablePreset(null);
                  applyPreset(preset);
                }}
              />
            ))}
          </>
        )}

        {activeTab === "typography" && (
          <>
            <h3 className={sheetStyles.group}>字体</h3>
            <div role="group" aria-label="字体" className={styles.choices}>
              {FONTS.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={fontFamily === value}
                  onClick={() => setFontFamily(value)}
                  className={`word-line ${styles.font} ${lyricFontClass(value)}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <h3 className={sheetStyles.group}>大小和间距</h3>
            <BarSlider
              label="字号"
              min={12}
              max={24}
              value={fontSize}
              display={fontSize}
              onChange={custom(setFontSize)}
            />
            <BarSlider
              label="行距"
              min={1}
              max={2}
              step={0.1}
              value={lineHeight}
              display={lineHeight.toFixed(1)}
              onChange={custom(setLineHeight)}
            />
            <BarSlider
              label="粗细"
              min={300}
              max={900}
              step={100}
              value={fontWeight}
              display={fontWeight}
              onChange={custom(setFontWeight)}
            />
            <h3 className={sheetStyles.group}>对齐</h3>
            <TextTabs label="对齐" value={alignment} options={ALIGNMENTS} onChange={setAlignment} />
          </>
        )}

        {activeTab === "bilingual" && (
          <div className="pt-4">
            <SwitchRow
              label="显示译文"
              note="歌词带译文时，显示在原文下方"
              checked={showTranslation}
              onChange={custom(setShowTranslation)}
            />
            <SwitchRow
              label="显示音译"
              note="歌词带拼音或罗马音时显示"
              checked={showTransliteration}
              onChange={custom(setShowTransliteration)}
            />
            {MOTION_CONTROLS_READY && (
              <>
                <h3 className={sheetStyles.group}>动画</h3>
                <TextTabs
                  label="动画"
                  value={animationType}
                  options={ANIMATIONS}
                  onChange={setAnimationType}
                />
                <BarSlider
                  label="动画速度"
                  min={0.5}
                  max={2}
                  step={0.1}
                  value={animationSpeed}
                  display={`${animationSpeed.toFixed(1)}x`}
                  onChange={setAnimationSpeed}
                />
                <BarSlider
                  label="律动强度"
                  min={0.5}
                  max={1.5}
                  step={0.1}
                  value={animationIntensity}
                  display={`${Math.round(animationIntensity * 100)}%`}
                  onChange={setAnimationIntensity}
                />
              </>
            )}
          </div>
        )}

        {activeTab === "effects" && (
          <>
            <h3 className={sheetStyles.group}>颜色</h3>
            {(
              [
                ["当前句", currentLineColor, setCurrentLineColor],
                ["其余句", inactiveLineColor, setInactiveLineColor],
                ["译文", translationColor, setTranslationColor],
              ] as const
            ).map(([label, value, set]) => {
              const own = customLyricColor(value);
              return (
                <div key={label} className={`${sheetStyles.row} flex-wrap py-2`}>
                  <b className={sheetStyles.text}>{label}</b>
                  <div className={styles.swatches}>
                    <button
                      type="button"
                      aria-label={`${label}跟随页面`}
                      title="跟随页面"
                      aria-pressed={!own}
                      onClick={() => set(FOLLOW_PAGE)}
                      className={styles.swatch}
                      style={{ backgroundColor: "rgb(var(--c-ink))" }}
                    />
                    {QUICK_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        aria-label={`${label}设为 ${color}`}
                        aria-pressed={own?.toUpperCase() === color}
                        onClick={() => set(color)}
                        className={styles.swatch}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                    <input
                      type="color"
                      aria-label={`自选${label}颜色`}
                      title="自己选"
                      value={own?.startsWith("#") ? own : FOLLOW_PAGE}
                      onChange={(event) => set(event.target.value)}
                    />
                  </div>
                </div>
              );
            })}
            <h3 className={sheetStyles.group}>发光和描边</h3>
            <SwitchRow
              label="文字发光"
              note="当前句选了颜色时才看得到"
              checked={textShadow}
              onChange={setTextShadow}
            />
            {textShadow && (
              <BarSlider
                label="光晕大小"
                max={50}
                value={textShadowBlur}
                display={textShadowBlur}
                onChange={setTextShadowBlur}
              />
            )}
            <SwitchRow
              label="文字描边"
              note="背景杂乱时更容易看清"
              checked={textStroke}
              onChange={setTextStroke}
            />
            {textStroke && (
              <BarSlider
                label="描边粗细"
                max={5}
                step={0.5}
                value={textStrokeWidth}
                display={textStrokeWidth}
                onChange={setTextStrokeWidth}
              />
            )}
          </>
        )}
      </div>
    </SideSheet>
  );
};
