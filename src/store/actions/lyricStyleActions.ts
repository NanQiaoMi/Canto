import { colourStyle, readingStyle } from "@/lib/lyrics/lyricSchemes";
import type { LyricReadabilityPreset } from "@/lib/lyrics/readabilityPresets";
import { useLyricSettingsStore, type LyricPreset } from "@/store/lyricSettingsStore";

export const pickReading = (preset: LyricReadabilityPreset): void => {
  useLyricSettingsStore.setState(readingStyle(preset));
};

export const pickColour = (preset: LyricPreset): void => {
  useLyricSettingsStore.setState(colourStyle(preset));
};
