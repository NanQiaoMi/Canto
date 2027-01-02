import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_SHORTCUTS, type ShortcutBinding } from "./keyboardShortcuts/defaults";

export type { ShortcutBinding };

export interface UserShortcutOverride {
  id: string;
  keys: string[];
}

interface KeyboardShortcutsState {
  defaults: ShortcutBinding[];
  overrides: UserShortcutOverride[];
  isRecording: boolean;
  recordingId: string | null;

  getBinding: (id: string) => string[];
  setBinding: (id: string, keys: string[]) => { success: boolean; conflicts: string[] };
  resetBinding: (id: string) => void;
  resetAll: () => void;
  setIsRecording: (id: string | null) => void;
  getAllBindings: () => ShortcutBinding[];
}

export const useKeyboardShortcutsStore = create<KeyboardShortcutsState>()(
  persist(
    (set, get) => ({
      defaults: DEFAULT_SHORTCUTS,
      overrides: [],
      isRecording: false,
      recordingId: null,

      getBinding: (id) => {
        const state = get();
        const override = state.overrides.find((o) => o.id === id);
        if (override) return override.keys;
        const def = state.defaults.find((d) => d.id === id);
        return def ? def.keys : [];
      },

      setBinding: (id, keys) => {
        const state = get();
        const allBindings = state.getAllBindings();
        const conflicts: string[] = [];

        for (const b of allBindings) {
          if (b.id === id) continue;
          const existingKeys = state.getBinding(b.id);
          // 每个元素是一条独立绑定，任意一条相同就会一键触发两个动作。
          if (existingKeys.some((k) => keys.some((key) => key.toLowerCase() === k.toLowerCase()))) {
            conflicts.push(b.label);
          }
        }

        if (conflicts.length > 0) {
          return { success: false, conflicts };
        }

        set((s) => ({
          overrides: [...s.overrides.filter((o) => o.id !== id), { id, keys }],
        }));

        return { success: true, conflicts };
      },

      resetBinding: (id) => {
        set((s) => ({
          overrides: s.overrides.filter((o) => o.id !== id),
        }));
      },

      resetAll: () => {
        set({ overrides: [] });
      },

      setIsRecording: (id) => {
        set({ isRecording: id !== null, recordingId: id });
      },

      getAllBindings: () => {
        return get().defaults;
      },
    }),
    {
      skipHydration: true,
      name: "keyboard-shortcuts-store-v1",
      partialize: (state) => ({
        overrides: state.overrides,
      }),
    }
  )
);
