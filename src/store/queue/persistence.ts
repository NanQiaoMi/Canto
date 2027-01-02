// 「接着放」怎么存进 localStorage。存完整的一列；放不下时先去掉离现在最远的，绝不写成空的。
import type { PersistStorage, StorageValue } from "zustand/middleware";
import { reportStorageDegraded } from "@/lib/storage/degradedNotifier";
import type { PersistCandidate } from "@/lib/storage/quotaPolicy";
import { writeWithPolicy } from "@/lib/storage/quotaPolicy";
import { toMinimalPersistedSong, type HistorySong, type PersistedQueueSongLike } from "./helpers";

export interface PersistedQueueState {
  queue: PersistedQueueSongLike[];
  currentIndex: number;
  history: HistorySong[];
  playThroughMode: "normal" | "play-through";
}

const SHORT_HISTORY = 5;
/** 再放不下也留这么多首 */
const MIN_SONGS = 50;
/** 每次放不下就留四分之三再试 */
const SHRINK = 0.75;

export function clampQueueIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  return Math.max(0, Math.min(index, length - 1));
}

/** 只留 keep 首：先去掉放过的，还多就从最后面去 */
export function keepNearest<T>(queue: T[], currentIndex: number, keep: number) {
  const from = Math.max(0, Math.min(currentIndex, queue.length - keep));
  return { queue: queue.slice(from, from + keep), currentIndex: currentIndex - from };
}

/** 每换一首歌都会存，所以用到哪份才准备哪份 */
function* candidates(value: StorageValue<PersistedQueueState>): Generator<PersistCandidate> {
  yield { value: JSON.stringify(value) };

  let state = { ...value.state, history: value.state.history.slice(0, SHORT_HISTORY) };
  const pack = () => JSON.stringify({ ...value, state });
  yield { value: pack(), degradedTo: "history-trimmed" };

  while (state.queue.length > MIN_SONGS) {
    const keep = Math.max(MIN_SONGS, Math.floor(state.queue.length * SHRINK));
    state = { ...state, ...keepNearest(state.queue, state.currentIndex, keep) };
    yield { value: pack(), degradedTo: "queue-trimmed" };
  }

  state = { ...state, history: [], queue: state.queue.map(toMinimalPersistedSong) };
  yield { value: pack(), degradedTo: "minimal-songs" };
}

/** 少存了几首只说一次，等完整存下过再说 */
let hasReportedDrop = false;

export const queueStorage: PersistStorage<PersistedQueueState> = {
  getItem: (name) => {
    try {
      const value = localStorage.getItem(name);
      return value ? JSON.parse(value) : null;
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    const outcome = writeWithPolicy(candidates(value), (serialized) => {
      localStorage.setItem(name, serialized);
    });
    if (!outcome.ok) {
      reportStorageDegraded({ key: name, reason: outcome.reason });
      window.dispatchEvent(new CustomEvent("mimi:queue-persist-failed", { detail: { key: name } }));
      return;
    }
    const { degradedTo } = outcome;
    if (!degradedTo) {
      hasReportedDrop = false;
      return;
    }
    const saved = queueStorage.getItem(name) as StorageValue<PersistedQueueState> | null;
    const dropped = value.state.queue.length - (saved?.state.queue.length ?? 0);
    if (dropped > 0 && hasReportedDrop) return;
    hasReportedDrop = dropped > 0;
    reportStorageDegraded({
      key: name,
      reason: "quota",
      degradedTo,
      ...(dropped > 0 && { droppedSongs: dropped }),
    });
  },
  removeItem: (name) => localStorage.removeItem(name),
};
