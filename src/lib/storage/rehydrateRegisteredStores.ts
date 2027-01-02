import { KEPT_KEY } from "@/lib/library/keptSongs";
import { PLAYLISTS_KEY, PLAYLISTS_RESTORED } from "@/lib/library/savedPlaylists";
import { readVisualPack } from "@/lib/visualization/visualPack";

export type RehydrateHandle = () => void | Promise<void>;

interface PersistLike {
  persist?: {
    rehydrate?: () => void | Promise<void>;
  };
}

type StoreLoader = () => Promise<unknown>;

const explicitHandles = new Map<string, RehydrateHandle>();

/**
 * Register a store-specific rehydrate handle. Used by tests and by stores that cannot be
 * imported lazily from this module.
 */
export function registerRehydrateHandle(key: string, handle: RehydrateHandle): void {
  explicitHandles.set(key, handle);
}

export function clearRehydrateHandles(): void {
  explicitHandles.clear();
}

/**
 * Lazy store loaders. Dynamic imports avoid a static import cycle between
 * backupRestoreStore -> rehydrateRegisteredStores -> every persisted store.
 * Keys not listed here are treated as no-op when an explicit handle is absent.
 */
const STORE_LOADERS: Readonly<Record<string, StoreLoader>> = {
  "audio-store-v4": async () => (await import("@/store/audioStore")).useAudioStore,
  "player-store": async () => (await import("@/store/playerStore")).usePlayerStore,
  "queue-store-v5": async () => (await import("@/store/queueStore")).useQueueStore,
  "visual-settings-v4": async () =>
    (await import("@/store/visualSettingsStore")).useVisualSettingsStore,
  "mimi-gesture-settings-v1": async () =>
    (await import("@/store/gestureSettingsStore")).useGestureSettingsStore,
  "recommendation-storage": async () =>
    (await import("@/store/recommendationStore")).useRecommendationStore,
  "library-manager-store-v4": async () =>
    (await import("@/store/libraryManagerStore")).useLibraryManagerStore,
  "playlist-group-store-v1": async () =>
    (await import("@/store/playlistGroupStore")).usePlaylistGroupStore,
  "lyrics-cover-store-v4": async () =>
    (await import("@/store/lyricsCoverStore")).useLyricsCoverStore,
  "ui-store-v2": async () => (await import("@/store/uiStore")).useUIStore,
  "audio-effects-store-v2": async () =>
    (await import("@/store/audioEffectsStore")).useAudioEffectsStore,
  "audio-processing-store-v5": async () =>
    (await import("@/store/audioProcessingStore")).useAudioProcessingStore,
  mimi_audio_source_settings: async () =>
    (await import("@/store/audioSourceStore")).useAudioSourceStore,
  "crossfade-store-v5": async () => (await import("@/store/crossfadeStore")).useCrossfadeStore,
  "dsd-processing-store-v5": async () =>
    (await import("@/store/dsdProcessingStore")).useDSDProcessingStore,
  "vibe-emotion-store-v2": async () => (await import("@/store/emotionStore")).useEmotionStore,
  "eq-store": async () => (await import("@/store/eqStore")).useEQStore,
  "favorites-store": async () => (await import("@/store/favoritesStore")).useFavoritesStore,
  "format-conversion-store-v5": async () =>
    (await import("@/store/formatConversionStore")).useFormatConversionStore,
  "hires-store-v5": async () => (await import("@/store/hiresStore")).useHiResStore,
  "keyboard-shortcuts-store-v1": async () =>
    (await import("@/store/keyboardShortcutsStore")).useKeyboardShortcutsStore,
  "mimi-knowledge-storage-v3": async () =>
    (await import("@/store/knowledgeStore")).useKnowledgeStore,
  "library-health-store-v5": async () =>
    (await import("@/store/libraryHealthStore")).useLibraryHealthStore,
  "journal-store-v1": async () =>
    (await import("@/store/listeningJournalStore")).useListeningJournalStore,
  "lyric-settings-storage": async () =>
    (await import("@/store/lyricSettingsStore")).useLyricSettingsStore,
  "lyrics-search-storage": async () =>
    (await import("@/store/lyricsSearchStore")).useLyricsSearchStore,
  "metadata-editor-store-v5": async () =>
    (await import("@/store/metadataEditorStore")).useMetadataEditorStore,
  "performance-v8-store": async () =>
    (await import("@/store/performanceV8Store")).usePerformanceV8Store,
  "player-skin-store-v1": async () => (await import("@/store/playerSkinStore")).usePlayerSkinStore,
  "professional-mode-store-v5": async () =>
    (await import("@/store/professionalModeStore")).useProfessionalModeStore,
  "smart-playlist-store-v4": async () =>
    (await import("@/store/smartPlaylistStore")).useSmartPlaylistStore,
  "spectrum-store-v5": async () => (await import("@/store/spectrumStore")).useSpectrumStore,
  "stats-achievements-store-v4": async () =>
    (await import("@/store/statsAchievementsStore")).useStatsAchievementsStore,
  "track-cutting-store-v5": async () =>
    (await import("@/store/trackCuttingStore")).useTrackCuttingStore,
  "visualization-store-v1": async () =>
    (await import("@/store/visualizationStore")).useVisualizationStore,
  "waveform-store-v5": async () => (await import("@/store/waveformStore")).useWaveformStore,
};

export const REHYDRATABLE_KEYS: readonly string[] = Object.keys(STORE_LOADERS);

interface RehydrateResult {
  ok: string[];
  failed: string[];
}

function readPersist(store: unknown): PersistLike["persist"] {
  // Zustand stores are callable functions with a .persist property, not plain objects.
  if (store === null || (typeof store !== "object" && typeof store !== "function"))
    return undefined;
  const candidate = store as PersistLike;
  return candidate.persist;
}

/**
 * Rehydrate zustand-persist stores after a backup restore.
 * Failures are collected instead of thrown so the restore report can show them.
 */
export async function rehydrateRegisteredStores(
  keys?: readonly string[]
): Promise<RehydrateResult> {
  const result: RehydrateResult = { ok: [], failed: [] };
  const targets = keys && keys.length > 0 ? Array.from(new Set(keys)) : [...REHYDRATABLE_KEYS];

  for (const key of targets) {
    if (key === PLAYLISTS_KEY) {
      window.dispatchEvent(new Event(PLAYLISTS_RESTORED));
      result.ok.push(key);
      continue;
    }
    if (key === KEPT_KEY) {
      (await import("@/store/playlistStore")).reloadKeptSongs();
      result.ok.push(key);
      continue;
    }
    const explicit = explicitHandles.get(key);
    if (explicit) {
      try {
        await explicit();
        result.ok.push(key);
      } catch {
        result.failed.push(key);
      }
      continue;
    }

    const loader = STORE_LOADERS[key];
    if (!loader) {
      result.ok.push(key);
      continue;
    }
    try {
      const store = await loader();
      const persist = readPersist(store);
      if (persist && typeof persist.rehydrate === "function") {
        await persist.rehydrate();
      }
      result.ok.push(key);
    } catch {
      result.failed.push(key);
    }
  }

  // 备份里带着可视化的设置，而这里没选过要不要，就当已经添加
  readVisualPack();
  return result;
}
