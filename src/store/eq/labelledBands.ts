/** eq-store v3：以前 10 个滑杆写进了 30 格里的前 10 格（实际都是低音），现在挪到各自标的频率上。 */
import { EQ_STORED_BANDS, toStoredBands } from "@/lib/audio/eqResponse";
import { DEFAULT_EQ_PRESETS, type EQPreset, type EQPresetId } from "./types";

/** v2 的内置预设，只用来认出「当时选的是哪个」 */
const V2_PRESETS: Partial<Record<EQPresetId, number[]>> = {
  pop: [2, 1, 0, -1, -1, 0, 1, 2, 2, 2, 1],
  rock: [4, 3, 1, 0, -1, -1, 0, 2, 3, 4, 4, 3, 2, 1],
  classical: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 2, 2, 1],
  jazz: [1, 1, 1, 0, 0, 0, 0, 1, 2, 2, 2, 1],
  vocal: [-2, -1, 0, 1, 2, 3, 3, 2, 1],
  light: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -1, -1, -1],
  bass: [5, 5, 4, 3, 2, 1],
  treble: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 5, 5, 5, 5, 5],
};

/** 选过内置预设的换成同名的新预设；自己拉的，滑杆上是几还是几，只是挪到它标的频率上 */
export function moveBandsToLabels(bands: unknown): unknown {
  if (!Array.isArray(bands) || bands.length !== EQ_STORED_BANDS) return bands;
  for (const [id, old] of Object.entries(V2_PRESETS)) {
    if (bands.every((gain, i) => gain === (old[i] ?? 0))) {
      return [...DEFAULT_EQ_PRESETS[id as EQPresetId]];
    }
  }
  return toStoredBands(bands.slice(0, 10).map((gain) => Number(gain) || 0));
}

/** 正在用的音色和存过的预设一起挪；其余字段原样留着 */
export function moveEQToLabels(saved: Record<string, unknown>): Record<string, unknown> {
  const merged = { ...saved };
  if (merged.eqBands !== undefined) merged.eqBands = moveBandsToLabels(merged.eqBands);
  if (Array.isArray(merged.eqPresets)) {
    merged.eqPresets = (merged.eqPresets as EQPreset[]).map((preset) => ({
      ...preset,
      bands: moveBandsToLabels(preset.bands),
    }));
  }
  if (merged.customEQPresets && typeof merged.customEQPresets === "object") {
    merged.customEQPresets = Object.fromEntries(
      Object.entries(merged.customEQPresets).map(([name, bands]) => [
        name,
        moveBandsToLabels(bands),
      ])
    );
  }
  return merged;
}
