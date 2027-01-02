import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_DEGRADED_EVENT, type StorageDegradedDetail } from "@/lib/storage/degradedNotifier";
import { useQueueStore } from "@/store/queueStore";
import type { Song } from "@/types/song";
import { keepNearest } from "./persistence";

const KEY = "queue-store-v5";
const songs = (count: number): Song[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `s${i}`,
    title: `第 ${i} 首`,
    artist: "某人",
    duration: 200,
    source: "netease",
    audioUrl: `https://example.com/${i}.mp3`,
  }));
const saved = () => JSON.parse(localStorage.getItem(KEY)!).state;

const nativeSetItem = Storage.prototype.setItem;
let room = Infinity;
let events: StorageDegradedDetail[] = [];
const listen = (event: Event) => events.push((event as CustomEvent<StorageDegradedDetail>).detail);

beforeEach(() => {
  localStorage.clear();
  room = Infinity;
  events = [];
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
    if (value.length > room) throw new DOMException("quota", "QuotaExceededError");
    nativeSetItem.call(this, key, value);
  });
  useQueueStore.setState({ queue: [], currentIndex: 0, history: [] });
  window.addEventListener(STORAGE_DEGRADED_EVENT, listen);
});
afterEach(() => {
  window.removeEventListener(STORAGE_DEGRADED_EVENT, listen);
  vi.restoreAllMocks();
});

describe("「接着放」的保存", () => {
  it("放得下就一首不少", () => {
    useQueueStore.setState({ queue: songs(3000), currentIndex: 2500 });
    expect(saved().queue).toHaveLength(3000);
    expect(saved().currentIndex).toBe(2500);
    expect(events).toEqual([]);
  });

  it("放不下时先去掉放过的，正在放的和后面的留着，并说少了几首", () => {
    room = 30_000;
    useQueueStore.setState({ queue: songs(400), currentIndex: 300 });
    const { queue, currentIndex } = saved();
    expect(queue.length).toBeGreaterThanOrEqual(50);
    expect(queue[currentIndex].id).toBe("s300");
    expect(queue.at(-1).id).toBe("s399");
    // 留下的都还放得了
    expect(queue[0].audioUrl).toBeTruthy();
    expect(events).toEqual([
      expect.objectContaining({ key: KEY, droppedSongs: 400 - queue.length }),
    ]);
    // 这次打开的还是整列
    expect(useQueueStore.getState().queue).toHaveLength(400);
  });

  it("少存了只说一次，完整存下过再少才再说", () => {
    room = 30_000;
    useQueueStore.setState({ queue: songs(400), currentIndex: 300 });
    useQueueStore.getState().setCurrentIndex(301);
    expect(events).toHaveLength(1);
    room = Infinity;
    useQueueStore.getState().setCurrentIndex(302);
    expect(saved().queue).toHaveLength(400);
    room = 30_000;
    useQueueStore.getState().setCurrentIndex(303);
    expect(events).toHaveLength(2);
  });

  it.each([
    [0, [0, 1, 2, 3], 0],
    [5, [5, 6, 7, 8], 0],
    [9, [6, 7, 8, 9], 3],
  ])("放到第 %i 首时留哪几首", (at, queue, currentIndex) => {
    expect(keepNearest([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], at, 4)).toEqual({ queue, currentIndex });
  });
});
