import { beforeEach, describe, expect, it, vi } from "vitest";

const files = new Map<string, { id: string }>();
let isBroken = false;
let whileReading: (() => Promise<unknown>) | undefined;
vi.mock("./coverCache", () => ({ deleteCoversFromCache: vi.fn(async () => undefined) }));
vi.mock("./localMusicStorage", () => ({
  getAllStoredMusic: async () => [...files.values()],
  getAllStoredMusicInfo: async () => {
    const records = [...files.values()];
    await whileReading?.();
    return records;
  },
  deleteStoredMusics: async (ids: string[]) => {
    if (isBroken) throw new Error("锁住了");
    for (const id of ids) files.delete(id);
  },
}));

/** 重新载入模块，相当于刷新页面 */
const open = async () => {
  vi.resetModules();
  return import("./pendingRemovals");
};
const idsOf = (records: { id: string }[]) => records.map(({ id }) => id);

beforeEach(() => {
  localStorage.clear();
  isBroken = false;
  whileReading = undefined;
  files.clear();
  for (const id of ["a", "b", "c"]) files.set(id, { id });
});

describe("拿掉的歌", () => {
  it("能撤销的几秒里不列出来，也不真删；撤销后回来", async () => {
    const page = await open();
    page.markForRemoval(["a"]);
    expect(idsOf(await page.readLibraryRecords())).toEqual(["b", "c"]);
    expect(files.has("a")).toBe(true);
    page.keepAfterAll(["a"]);
    expect(idsOf(await page.readLibraryRecords())).toEqual(["a", "b", "c"]);
  });

  it("没等到真删就刷新，下次打开接着删完", async () => {
    (await open()).markForRemoval(["a", "b"]);
    expect(idsOf(await (await open()).readLibraryRecords())).toEqual(["c"]);
    expect(idsOf([...files.values()])).toEqual(["c"]);
    expect(localStorage.length).toBe(0);
  });

  it("导入页列清单时，刚拿掉的不出来；读到一半正好删完的也不出来", async () => {
    const page = await open();
    page.markForRemoval(["a"]);
    expect(idsOf(await page.readLibraryInfos())).toEqual(["b", "c"]);
    whileReading = () => page.removeNow(["a"]);
    expect(idsOf(await page.readLibraryInfos())).toEqual(["b", "c"]);
  });

  it("没删成的继续藏着，下次再删", async () => {
    const page = await open();
    page.markForRemoval(["a"]);
    isBroken = true;
    expect(await page.removeNow(["a"])).toBe(1);
    expect(idsOf(await page.readLibraryRecords())).toEqual(["b", "c"]);
    isBroken = false;
    await (await open()).readLibraryRecords();
    expect(files.has("a")).toBe(false);
  });
});
