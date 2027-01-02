"use client";

import React from "react";
import { formatArtist } from "@/lib/library/artistName";
import { useShallow } from "zustand/react/shallow";
import { sheetStyles } from "@/components/paper/SideSheet";
import { useBilingualLyricParser } from "@/hooks/useBilingualLyricParser";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { customLyricColor, lyricFontClass, printedLyricColor } from "@/lib/lyrics/lyricLayout";
import {
  colourStyle,
  isColourInUse,
  isReadingInUse,
  readingStyle,
} from "@/lib/lyrics/lyricSchemes";
import { LYRIC_READABILITY_PRESETS } from "@/lib/lyrics/readabilityPresets";
import { pickColour, pickReading } from "@/store/actions/lyricStyleActions";
import {
  lyricPresets,
  useLyricSettingsStore,
  type LyricSettings,
} from "@/store/lyricSettingsStore";
import { usePlayerStore } from "@/store/playerStore";
import styles from "./LyricSettingsPanel.module.css";

const READING_COPY = {
  cinema: { title: "影院", note: "大字，行距适中，不带译文" },
  reading: { title: "阅读", note: "行距宽松，带译文" },
  karaoke: { title: "卡拉OK", note: "最粗，暖黄，带译文" },
};

const COLOUR_COPY: Record<string, string> = {
  默认: "跟随页面的墨色",
  霓虹: "荧光绿，带光晕",
  复古: "旧海报的金黄，描一道边",
  极简: "细字，什么都不加",
  梦幻: "淡紫，带柔和的光晕",
};

interface LyricLines {
  current: string;
  translation?: string;
  transliteration?: string;
  next?: string;
}

/** 正在放的那句和下一句；没有歌词时用歌名和歌手 */
function useLyricLines(): LyricLines {
  const song = usePlayerStore((state) => state.currentSong);
  const { lyrics, getCurrentLyricIndex } = useBilingualLyricParser(
    song?.lyrics,
    song?.translationLyrics,
    song?.transliterationLyrics
  );
  const index = usePlaybackClock((state) => Math.max(0, getCurrentLyricIndex(state.currentTime)));
  const line = lyrics.merged[index];
  if (!line)
    return {
      current: song?.title || "放一首歌，这里换成它的歌词",
      next: song ? formatArtist(song.artist) : undefined,
    };
  return {
    // 间奏那几秒是空行，用歌名顶上
    current: line.original || song?.title || "",
    translation: line.translation,
    transliteration: line.transliteration,
    next: lyrics.merged[index + 1]?.original,
  };
}

type PrintSettings = Pick<
  LyricSettings,
  | "fontWeight"
  | "currentLineColor"
  | "textShadow"
  | "textShadowBlur"
  | "textShadowColor"
  | "textStroke"
  | "textStrokeWidth"
  | "textStrokeColor"
>;

const printStyle = (settings: PrintSettings): React.CSSProperties => ({
  color: printedLyricColor(settings.currentLineColor),
  fontWeight: settings.fontWeight,
  textShadow:
    settings.textShadow && customLyricColor(settings.currentLineColor)
      ? `0 0 ${settings.textShadowBlur}px ${settings.textShadowColor}`
      : undefined,
  WebkitTextStroke: settings.textStroke
    ? `${settings.textStrokeWidth}px ${settings.textStrokeColor}`
    : undefined,
});

const useStyleSettings = () =>
  useLyricSettingsStore(
    useShallow((state) => ({
      showTranslation: state.showTranslation,
      showTransliteration: state.showTransliteration,
      fontSize: state.fontSize,
      lineHeight: state.lineHeight,
      fontFamily: state.fontFamily,
      fontWeight: state.fontWeight,
      alignment: state.alignment,
      currentLineColor: state.currentLineColor,
      inactiveLineColor: state.inactiveLineColor,
      translationColor: state.translationColor,
      textShadow: state.textShadow,
      textShadowColor: state.textShadowColor,
      textShadowBlur: state.textShadowBlur,
      textStroke: state.textStroke,
      textStrokeColor: state.textStrokeColor,
      textStrokeWidth: state.textStrokeWidth,
    }))
  );

export function LyricPreview() {
  const settings = useStyleSettings();
  const lines = useLyricLines();
  const inactive = printedLyricColor(settings.inactiveLineColor);
  const size = settings.fontSize * 1.7;

  return (
    <div
      data-lyric-preview
      className={`${sheetStyles.now} ${styles.preview} ${lyricFontClass(settings.fontFamily)}`}
      style={{ textAlign: settings.alignment, lineHeight: settings.lineHeight }}
    >
      <p style={{ ...printStyle(settings), fontSize: size }}>{lines.current}</p>
      {settings.showTransliteration && lines.transliteration && <p>{lines.transliteration}</p>}
      {settings.showTranslation && lines.translation && (
        <p style={{ color: printedLyricColor(settings.translationColor) }}>{lines.translation}</p>
      )}
      {lines.next && (
        <p
          className={inactive ? undefined : styles.side}
          style={{ color: inactive, fontSize: size * 0.64 }}
        >
          {lines.next}
        </p>
      )}
    </div>
  );
}

interface SampleProps {
  title: string;
  note: string;
  /** 印这一条用的样子 */
  look: LyricSettings;
  lines: LyricLines;
  size: number;
  selected: boolean;
  onPick: () => void;
}

/** 一条样张：正在唱的这句按这个样子印出来，点它就换上 */
function Sample({ title, note, look, lines, size, selected, onPick }: SampleProps) {
  const inactive = printedLyricColor(look.inactiveLineColor);
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`${title}，${note}`}
      onClick={onPick}
      className={styles.sample}
    >
      <span
        className={`${styles.lines} ${lyricFontClass(look.fontFamily)}`}
        style={{ lineHeight: look.lineHeight }}
      >
        <span style={{ ...printStyle(look), fontSize: size }}>{lines.current}</span>
        {look.showTranslation && lines.translation && (
          <span style={{ color: printedLyricColor(look.translationColor) }}>
            {lines.translation}
          </span>
        )}
        {lines.next && (
          <span
            className={inactive ? undefined : styles.faint}
            style={{ color: inactive, fontSize: size * 0.64 }}
          >
            {lines.next}
          </span>
        )}
      </span>
      <span className={styles.caption}>
        <b>{title}</b>
        <span>{note}</span>
        {selected && <em>在用</em>}
      </span>
    </button>
  );
}

export function LyricSamples() {
  const settings = useStyleSettings();
  const lines = useLyricLines();
  const all = { ...useLyricSettingsStore.getInitialState(), ...settings };

  return (
    <>
      <h3 className={sheetStyles.group}>方案</h3>
      {LYRIC_READABILITY_PRESETS.map((preset) => (
        <Sample
          key={preset.id}
          {...READING_COPY[preset.id]}
          look={{ ...all, ...readingStyle(preset) }}
          lines={lines}
          size={preset.fontSize * 1.4}
          selected={isReadingInUse(settings, preset)}
          onPick={() => pickReading(preset)}
        />
      ))}
      <h3 className={sheetStyles.group}>配色</h3>
      {lyricPresets.map((preset) => (
        <Sample
          key={preset.name}
          title={preset.name}
          note={COLOUR_COPY[preset.name] ?? preset.description}
          look={{ ...all, ...colourStyle(preset), lineHeight: 1.4, showTranslation: false }}
          lines={lines}
          size={24}
          selected={isColourInUse(settings, preset)}
          onPick={() => pickColour(preset)}
        />
      ))}
    </>
  );
}
