import { beforeEach, describe, expect, it } from "vitest";
import { usePlaylistGroupStore, type PlaylistGroup } from "@/store/playlistGroupStore";
import { useToastStore } from "@/store/toastStore";
import { deleteMixWithUndo } from "./mixPlaylistActions";

const mix = (id: string): PlaylistGroup => ({
  id,
  type: "custom",
  name: `歌单${id}`,
  cover: `${id}.jpg`,
  songs: [{ id: `${id}-1`, title: id, artist: "", duration: 1, source: "local" }],
  createdAt: 1,
  updatedAt: 2,
});
const store = () => usePlaylistGroupStore.getState();
const ids = () =>
  store()
    .groups.map((group) => group.id)
    .join("");
const undo = (at = -1) => useToastStore.getState().toasts.at(at)?.action?.run();

describe("deleteMixWithUndo", () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
    usePlaylistGroupStore.setState({
      groups: ["a", "b", "c", "d"].map(mix),
      currentGroupId: null,
    });
  });

  it.each(["a", "b", "c", "d"])("删掉 %s 后撤销，位置和内容都和原来一样", (id) => {
    const before = store().groups;
    deleteMixWithUndo(mix(id));
    expect(ids()).toHaveLength(3);
    expect(useToastStore.getState().toasts.at(-1)?.message).toBe(`已删除混音歌单「歌单${id}」`);
    undo();
    expect(store().groups).toEqual(before);
  });

  it("期间新建、改名、删除的都留着", () => {
    deleteMixWithUndo(mix("c"));
    store().deleteGroup("a");
    store().updateGroup("b", { name: "改过" });
    usePlaylistGroupStore.setState({ groups: [...store().groups, mix("x")] });
    undo();
    expect(ids()).toBe("bcdx");
    expect(store().groups[0].name).toBe("改过");
  });

  it("连着删两张，先撤销哪张都能回到原来的顺序", () => {
    deleteMixWithUndo(mix("b"));
    deleteMixWithUndo(mix("c"));
    undo(0);
    undo(1);
    expect(ids()).toBe("abcd");
  });

  it("同一张已经在了就不再放一份", () => {
    deleteMixWithUndo(mix("b"));
    undo();
    undo();
    expect(ids()).toBe("abcd");
  });

  it("原来选中的是它，撤销后还选中它", () => {
    store().setCurrentGroup("b");
    deleteMixWithUndo(mix("b"));
    expect(store().currentGroupId).toBeNull();
    undo();
    expect(store().currentGroupId).toBe("b");
  });

  it("期间选了别的，或者原来没选它，都不改选中的", () => {
    store().setCurrentGroup("b");
    deleteMixWithUndo(mix("b"));
    store().setCurrentGroup("d");
    undo();
    expect(store().currentGroupId).toBe("d");

    store().setCurrentGroup(null);
    deleteMixWithUndo(mix("b"));
    undo();
    expect(store().currentGroupId).toBeNull();
  });

  it("找不到这张时什么都不做", () => {
    deleteMixWithUndo(mix("x"));
    expect(ids()).toBe("abcd");
    expect(useToastStore.getState().toasts).toHaveLength(0);
  });
});
