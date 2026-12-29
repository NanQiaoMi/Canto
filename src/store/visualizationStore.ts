import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { DEFAULT_EFFECT_SETTINGS, DEFAULT_PRESETS } from "@/lib/visualization/effectDefaults";
import {
  isEffect,
  type EffectSettings,
  type NumericEffectSettings,
  type VisualizationEffect,
  type VisualizationPreset,
} from "@/lib/visualization/effects";
import { createSafeStorage } from "@/lib/storage/safeStorage";

export type {
  EffectSettings,
  NumericEffectSettings,
  VisualizationEffect,
  VisualizationPreset,
} from "@/lib/visualization/effects";

interface VisualizationState {
  currentEffect: VisualizationEffect;
  presets: VisualizationPreset[];
  /** 画面现在正好是哪份存下来的样子；动过一项就不是了 */
  currentPresetId: string | null;
  showSongInfo: boolean;
  reactToMusic: boolean;

  effectSettings: EffectSettings;

  setCurrentEffect: (effect: VisualizationEffect) => void;
  toggleSongInfo: () => void;
  toggleReactToMusic: () => void;
  savePreset: (name: string) => void;
  loadPreset: (presetId: string) => void;
  deletePreset: (presetId: string) => void;
  /** 撤销删除：放回原来的位置 */
  restorePreset: (preset: VisualizationPreset, index: number) => void;
  updateEffectSettings: (
    effect: VisualizationEffect,
    settings: Partial<NumericEffectSettings>
  ) => void;
}

type SavedVisualization = Pick<
  VisualizationState,
  "currentEffect" | "presets" | "currentPresetId" | "effectSettings"
>;

export const useVisualizationStore = create<VisualizationState>()(
  persist(
    (set, get) => ({
      currentEffect: "cinematicOrientalInk",
      presets: DEFAULT_PRESETS,
      currentPresetId: null,
      showSongInfo: true,
      reactToMusic: true,
      effectSettings: DEFAULT_EFFECT_SETTINGS,

      setCurrentEffect: (effect) => set({ currentEffect: effect }),
      toggleSongInfo: () => set((state) => ({ showSongInfo: !state.showSongInfo })),
      toggleReactToMusic: () => set((state) => ({ reactToMusic: !state.reactToMusic })),

      savePreset: (name) => {
        const state = get();
        const newPreset: VisualizationPreset = {
          id: `preset-${Date.now()}`,
          name,
          effect: state.currentEffect,
          settings: { ...state.effectSettings[state.currentEffect] },
        };
        set({
          presets: [...state.presets, newPreset],
          currentPresetId: newPreset.id,
        });
      },

      loadPreset: (presetId) => {
        const state = get();
        const preset = state.presets.find((p) => p.id === presetId);
        if (preset) {
          set({
            currentEffect: preset.effect,
            currentPresetId: presetId,
            effectSettings: {
              ...state.effectSettings,
              [preset.effect]: { ...preset.settings },
            },
          });
        }
      },

      deletePreset: (presetId) => {
        const state = get();
        set({
          presets: state.presets.filter((p) => p.id !== presetId),
          currentPresetId: state.currentPresetId === presetId ? null : state.currentPresetId,
        });
      },

      restorePreset: (preset, index) =>
        set((state) => {
          if (state.presets.some((p) => p.id === preset.id)) return state;
          const presets = [...state.presets];
          presets.splice(index, 0, preset);
          return { presets };
        }),

      updateEffectSettings: (effect, settings) => {
        set((state) => ({
          currentPresetId:
            state.presets.find((p) => p.id === state.currentPresetId)?.effect === effect
              ? null
              : state.currentPresetId,
          effectSettings: {
            ...state.effectSettings,
            [effect]: { ...state.effectSettings[effect], ...settings },
          } as EffectSettings,
        }));
      },
    }),
    {
      name: "visualization-store-v1",
      version: 1,
      storage: createJSONStorage<SavedVisualization>(() =>
        createSafeStorage("visualization-store-v1")
      ),
      skipHydration: true,
      partialize: ({ currentEffect, presets, currentPresetId, effectSettings }) => ({
        currentEffect,
        presets,
        currentPresetId,
        effectSettings,
      }),
      // 画面和参数以后可能增减：认不出的画面不要，少了的参数用出厂的补上
      merge: (saved, current) => {
        const from = (saved ?? {}) as Partial<SavedVisualization>;
        const effectSettings = { ...current.effectSettings };
        for (const [id, settings] of Object.entries(from.effectSettings ?? {})) {
          if (isEffect(id)) effectSettings[id] = { ...effectSettings[id], ...settings };
        }
        return {
          ...current,
          currentEffect: isEffect(from.currentEffect) ? from.currentEffect : current.currentEffect,
          presets: from.presets?.filter((preset) => isEffect(preset.effect)) ?? current.presets,
          currentPresetId: from.currentPresetId ?? null,
          effectSettings,
        };
      },
    }
  )
);
