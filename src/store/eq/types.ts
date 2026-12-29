import { toStoredBands } from "@/lib/audio/eqResponse";

/** S6-5: EQ types and preset tables split from eqStore.ts to keep its line ratchet. */
export interface EQPreset {
  id: string;
  name: string;
  bands: number[];
}

/** Built-in preset ids; moved here from audioStore when eqStore became the only EQ owner. */
export type EQPresetId =
  | "flat"
  | "pop"
  | "rock"
  | "classical"
  | "jazz"
  | "vocal"
  | "light"
  | "bass"
  | "treble"
  | "custom1"
  | "custom2"
  | "custom3";

/** 每个数对应一个滑杆：32、64、125、250、500、1k、2k、4k、8k、16k 赫兹 */
export const DEFAULT_EQ_PRESETS: Record<EQPresetId, number[]> = {
  flat: toStoredBands([]),
  /** 人声和鼓点往前，低音稍厚 */
  pop: toStoredBands([1, 2, 1, 0, -1, 0, 2, 2, 2, 1]),
  /** 两头提、中间让，吉他和鼓更冲 */
  rock: toStoredBands([4, 3, 2, 0, -1, -1, 1, 3, 3, 3]),
  /** 基本不动，低音稍稳、高处留点空气 */
  classical: toStoredBands([2, 1, 0, 0, 0, 0, -1, 0, 2, 3]),
  /** 贝斯和镲片清楚，中间放松 */
  jazz: toStoredBands([2, 2, 1, 1, -1, -1, 0, 1, 2, 2]),
  /** 去掉低频的轰，突出 1k 到 4k 的咬字 */
  vocal: toStoredBands([-4, -3, -1, 0, 1, 3, 4, 3, 1, 0]),
  /** 压一点容易刺耳的 2k，适合小声久听 */
  light: toStoredBands([0, 1, 1, 0, -1, -1, -2, -1, 1, 2]),
  bass: toStoredBands([7, 6, 4, 2, 0, 0, 0, 0, 0, 0]),
  treble: toStoredBands([0, 0, 0, 0, 0, 0, 2, 4, 6, 6]),
  custom1: toStoredBands([]),
  custom2: toStoredBands([]),
  custom3: toStoredBands([]),
};

export const getDefaultEQPreset = (preset: EQPresetId): number[] =>
  DEFAULT_EQ_PRESETS[preset] ?? DEFAULT_EQ_PRESETS.flat;

export const DEFAULT_BANDS: number[] = new Array(30).fill(0);

export interface EQState {
  isEQEnabled: boolean;
  eqBands: number[];
  /** S6-5: selected built-in preset (formerly audioStore.currentEQPreset). */
  currentEQPreset: EQPresetId;
  /** S6-5: user-saved band maps (formerly audioStore.customEQPresets). */
  customEQPresets: Record<string, number[]>;
  eqPresets: EQPreset[];
  selectedPresetId: string | null;

  setEQEnabled: (enabled: boolean) => void;
  toggleEQ: () => void;
  setEQBands: (bands: number[]) => void;
  setEQBand: (index: number, value: number) => void;
  resetEQ: () => void;
  setCurrentEQPreset: (preset: EQPresetId) => void;
  loadEQPreset: (preset: EQPresetId) => void;
  saveCustomEQPreset: (name: string, bands: number[]) => void;
  savePreset: (name: string) => void;
  loadPreset: (presetId: string) => void;
  deletePreset: (presetId: string) => void;
}

export const EQ_DEFAULTS: Pick<
  EQState,
  | "isEQEnabled"
  | "eqBands"
  | "currentEQPreset"
  | "customEQPresets"
  | "eqPresets"
  | "selectedPresetId"
> = {
  isEQEnabled: true,
  eqBands: [...DEFAULT_BANDS],
  currentEQPreset: "flat",
  customEQPresets: {},
  eqPresets: [],
  selectedPresetId: null,
};
