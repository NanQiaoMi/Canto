import type { LyricPreset, LyricSettings } from "@/store/lyricSettingsStore";
import type { LyricReadabilityPreset } from "./readabilityPresets";

type Style = Partial<LyricSettings>;

/** 方案管字号、行距、粗细和译文，也带一套自己的颜色 */
export function readingStyle(preset: LyricReadabilityPreset): Style {
  const isKaraoke = preset.id === "karaoke";
  return {
    fontSize: preset.fontSize,
    lineHeight: preset.lineHeight,
    fontWeight: preset.weight,
    opacity: 1,
    showTranslation: preset.showTranslation,
    showTransliteration: false,
    currentLineColor: isKaraoke ? "#fff7ad" : "#ffffff",
    inactiveLineColor: `rgba(255,255,255,${preset.contrast})`,
    translationColor: "rgba(255,255,255,0.82)",
    textShadow: preset.glow > 0,
    textShadowColor: isKaraoke ? "rgba(255,210,90,0.35)" : "rgba(255,255,255,0.22)",
    textShadowBlur: preset.glow,
  };
}

/** 换配色只动颜色、粗细和字的效果，字号、行距、对齐和译文留着 */
export const colourStyle = (preset: LyricPreset): Style => preset.settings;

const SCHEME_KEYS = ["fontSize", "lineHeight", "showTranslation", "showTransliteration"] as const;

/** 换了配色也还算在用这个方案，动过字号、行距或译文就不算 */
export const isReadingInUse = (settings: Style, preset: LyricReadabilityPreset): boolean => {
  const style = readingStyle(preset);
  return SCHEME_KEYS.every((key) => settings[key] === style[key]);
};

export const isColourInUse = (settings: Style, preset: LyricPreset): boolean =>
  Object.entries(colourStyle(preset)).every(
    ([key, value]) => settings[key as keyof LyricSettings] === value
  );
