import { create } from "zustand";
import { persist } from "zustand/middleware";
import { detectBPMFromBlob } from "@/lib/audio/bpmDetector";
import { isDetectedBPM, type BPMInfo } from "@/lib/audio/bpmInfo";

export type { BPMInfo };

export interface CrossfadePreset {
  id: string;
  name: string;
  duration: number;
  curveType: "linear" | "exponential" | "s-curve";
  autoBPM: boolean;
  minBPMDiff: number;
}

export interface CrossfadeSettings {
  enabled: boolean;
  duration: number;
  curveType: "linear" | "exponential" | "s-curve";
  autoBPM: boolean;
  minBPMDiff: number;
  volumeCompensation: boolean;
  preserveSpatial: boolean;
}

export interface CrossfadeQueueItem {
  id: string;
  fromSongId: string;
  toSongId: string;
  fromBPM: number;
  toBPM: number;
  bpmMatchScore: number;
  status: "pending" | "processing" | "completed" | "error" | "preview-only";
  progress: number;
  outputBlob?: Blob;
  error?: string;
}

export interface CrossfadeState {
  settings: CrossfadeSettings;
  bpmDatabase: BPMInfo[];
  queue: CrossfadeQueueItem[];
  currentTaskId: string | null;
  totalProcessed: number;
  presets: CrossfadePreset[];

  setSettings: (settings: Partial<CrossfadeSettings>) => void;
  addBPMInfo: (info: BPMInfo) => void;
  getBPMInfo: (songId: string) => BPMInfo | undefined;
  analyzeSongBPM: (songId: string, audioBlob: Blob) => Promise<BPMInfo>;
  addToQueue: (fromSongId: string, toSongId: string, fromBPM: number, toBPM: number) => void;
  removeFromQueue: (itemId: string) => void;
  clearQueue: () => void;
  setCurrentTask: (taskId: string | null) => void;
  updateQueueItemStatus: (
    itemId: string,
    status: CrossfadeQueueItem["status"],
    progress?: number,
    outputBlob?: Blob,
    error?: string
  ) => void;
  incrementProcessed: () => void;
  resetStats: () => void;

  getPresets: () => CrossfadePreset[];
  applyPreset: (presetId: string) => void;
  saveAsPreset: (name: string) => void;
  deletePreset: (presetId: string) => void;

  calculateBPMMatchScore: (bpm1: number, bpm2: number) => number;
  findCompatiblePairs: (
    songs: Array<{ id: string; bpm?: number }>
  ) => Array<{ from: string; to: string; score: number }>;
}

const defaultSettings: CrossfadeSettings = {
  enabled: true,
  duration: 5,
  curveType: "s-curve",
  autoBPM: true,
  minBPMDiff: 10,
  volumeCompensation: true,
  preserveSpatial: false,
};

const defaultPresets: CrossfadePreset[] = [
  {
    id: "smooth",
    name: "平滑过渡",
    duration: 8,
    curveType: "s-curve",
    autoBPM: true,
    minBPMDiff: 5,
  },
  {
    id: "quick",
    name: "快速切换",
    duration: 3,
    curveType: "linear",
    autoBPM: false,
    minBPMDiff: 20,
  },
  {
    id: "club",
    name: "Club 风格",
    duration: 16,
    curveType: "exponential",
    autoBPM: true,
    minBPMDiff: 2,
  },
  {
    id: "dj",
    name: "DJ 混音",
    duration: 12,
    curveType: "s-curve",
    autoBPM: true,
    minBPMDiff: 3,
  },
];

export const useCrossfadeStore = create<CrossfadeState>()(
  persist(
    (set, get) => ({
      settings: defaultSettings,
      bpmDatabase: [],
      queue: [],
      currentTaskId: null,
      totalProcessed: 0,
      presets: defaultPresets,

      setSettings: (newSettings: Partial<CrossfadeSettings>) =>
        set((state) => ({
          settings: { ...state.settings, ...newSettings },
        })),

      addBPMInfo: (info: BPMInfo) =>
        set((state) => {
          const existing = state.bpmDatabase.findIndex((b) => b.songId === info.songId);
          if (existing >= 0) {
            const updated = [...state.bpmDatabase];
            updated[existing] = info;
            return { bpmDatabase: updated };
          }
          return { bpmDatabase: [...state.bpmDatabase, info] };
        }),

      getBPMInfo: (songId: string) => {
        const state = get();
        return state.bpmDatabase.find((b) => b.songId === songId);
      },

      analyzeSongBPM: async (songId: string, audioBlob: Blob): Promise<BPMInfo> => {
        const result = await detectBPMFromBlob(audioBlob);

        const bpmInfo: BPMInfo = {
          songId,
          bpm: result.bpm,
          confidence: result.confidence,
          timestamp: Date.now(),
          detector: result.detector,
        };

        get().addBPMInfo(bpmInfo);

        return bpmInfo;
      },

      addToQueue: (fromSongId: string, toSongId: string, fromBPM: number, toBPM: number) =>
        set((state) => {
          const score = get().calculateBPMMatchScore(fromBPM, toBPM);
          const newItem: CrossfadeQueueItem = {
            id: `cf-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
            fromSongId,
            toSongId,
            fromBPM,
            toBPM,
            bpmMatchScore: score,
            status: "pending",
            progress: 0,
          };
          return { queue: [...state.queue, newItem] };
        }),

      removeFromQueue: (itemId: string) =>
        set((state) => ({
          queue: state.queue.filter((item) => item.id !== itemId),
        })),

      clearQueue: () => set({ queue: [] }),

      setCurrentTask: (taskId: string | null) => set({ currentTaskId: taskId }),

      updateQueueItemStatus: (
        itemId: string,
        status: CrossfadeQueueItem["status"],
        progress?: number,
        outputBlob?: Blob,
        error?: string
      ) =>
        set((state) => ({
          queue: state.queue.map((item) =>
            item.id === itemId
              ? { ...item, status, progress: progress ?? item.progress, outputBlob, error }
              : item
          ),
        })),

      incrementProcessed: () => set((state) => ({ totalProcessed: state.totalProcessed + 1 })),

      resetStats: () => set({ totalProcessed: 0 }),

      getPresets: () => get().presets,

      applyPreset: (presetId: string) => {
        const preset = get().presets.find((p) => p.id === presetId);
        if (preset) {
          set({
            settings: {
              ...get().settings,
              duration: preset.duration,
              curveType: preset.curveType,
              autoBPM: preset.autoBPM,
              minBPMDiff: preset.minBPMDiff,
            },
          });
        }
      },

      saveAsPreset: (name: string) => {
        const settings = get().settings;
        const newPreset: CrossfadePreset = {
          id: `custom-${Date.now()}`,
          name,
          duration: settings.duration,
          curveType: settings.curveType,
          autoBPM: settings.autoBPM,
          minBPMDiff: settings.minBPMDiff,
        };
        set((state) => ({ presets: [...state.presets, newPreset] }));
      },

      deletePreset: (presetId: string) =>
        set((state) => ({
          presets: state.presets.filter((p) => p.id !== presetId),
        })),

      calculateBPMMatchScore: (bpm1: number, bpm2: number): number => {
        const diff = Math.abs(bpm1 - bpm2);
        if (diff < 2) return 100;
        if (diff < 5) return 90;
        if (diff < 10) return 70;
        if (diff < 20) return 50;

        return Math.max(0, 30 - (diff - 20));
      },

      findCompatiblePairs: (songs: Array<{ id: string; bpm?: number }>) => {
        const state = get();
        const pairs: Array<{ from: string; to: string; score: number }> = [];

        for (let i = 0; i < songs.length; i++) {
          const song1 = songs[i];
          const info1 = state.getBPMInfo(song1.id);
          const bpm1 = (isDetectedBPM(info1) ? info1.bpm : undefined) || song1.bpm;
          if (!bpm1) continue;

          for (let j = i + 1; j < songs.length; j++) {
            const song2 = songs[j];
            const info2 = state.getBPMInfo(song2.id);
            const bpm2 = (isDetectedBPM(info2) ? info2.bpm : undefined) || song2.bpm;
            if (!bpm2) continue;

            const score = state.calculateBPMMatchScore(bpm1, bpm2);
            if (score >= 100 - state.settings.minBPMDiff) {
              pairs.push({ from: song1.id, to: song2.id, score });
            }
          }
        }

        return pairs.sort((a, b) => b.score - a.score);
      },
    }),
    {
      skipHydration: true,
      name: "crossfade-store-v5",
      partialize: (state) => ({
        settings: state.settings,
        bpmDatabase: state.bpmDatabase.slice(-100),
        presets: state.presets,
        totalProcessed: state.totalProcessed,
      }),
    }
  )
);
