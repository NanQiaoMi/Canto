import { beforeEach, describe, expect, it } from "vitest";
import { usePlayerStore } from "@/store/playerStore";
import { useQueueStore } from "@/store/queueStore";
import { useToastStore } from "@/store/toastStore";
import type { Song } from "@/types/song";
import { clearQueueWithUndo, removeFromQueueWithUndo } from "./undoActions";

const song = (id: string): Song => ({ id, title: id, artist: "", duration: 1, source: "local" });
const ids = () =>
  useQueueStore
    .getState()
    .queue.map((item) => item.id)
    .join("");
const now = () => useQueueStore.getState().currentIndex;
const undo = () => useToastStore.getState().toasts.at(-1)?.action?.run();

describe("undoActions", () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
    useQueueStore.setState({ queue: ["a", "b", "c", "d"].map(song), currentIndex: 2 });
    usePlayerStore.setState({ currentSong: song("c") });
  });

  it.each([0, 1, 2, 3])("移除第 %i 首后撤销，顺序和当前位置都和原来一样", (index) => {
    removeFromQueueWithUndo(index);
    expect(ids()).toHaveLength(3);
    undo();
    expect(ids()).toBe("abcd");
    expect(now()).toBe(2);
  });

  it("移除后已经换了歌，撤销不会把位置拉回去", () => {
    removeFromQueueWithUndo(0);
    useQueueStore.getState().setCurrentIndex(2);
    undo();
    expect(ids()).toBe("abcd");
    expect(now()).toBe(3);
  });

  it("连着移除两首，倒着撤销能全部还原", () => {
    removeFromQueueWithUndo(1);
    removeFromQueueWithUndo(1);
    const [first, second] = useToastStore.getState().toasts;
    second.action?.run();
    first.action?.run();
    expect(ids()).toBe("abcd");
    expect(now()).toBe(2);
  });

  it("只有一首时移除也能还原", () => {
    useQueueStore.setState({ queue: [song("a")], currentIndex: 0 });
    removeFromQueueWithUndo(0);
    undo();
    expect(ids()).toBe("a");
    expect(now()).toBe(0);
  });

  it("清空能还原，清空后新加的歌接在后面", () => {
    clearQueueWithUndo();
    expect(ids()).toBe("");
    useQueueStore.getState().addToQueue(song("x"));
    undo();
    expect(ids()).toBe("abcdx");
    expect(now()).toBe(2);
  });

  it("清空后已经在放新加的歌，撤销后仍指着它", () => {
    clearQueueWithUndo();
    useQueueStore.getState().addToQueue(song("x"));
    usePlayerStore.setState({ currentSong: song("x") });
    undo();
    expect(now()).toBe(4);
  });

  it("本来就是空的，不弹提示", () => {
    useQueueStore.setState({ queue: [], currentIndex: 0 });
    clearQueueWithUndo();
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });
});
