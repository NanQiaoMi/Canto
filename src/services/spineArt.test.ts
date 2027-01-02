import { beforeEach, describe, expect, it, vi } from "vitest";

const engraver = vi.hoisted(() => ({ readCover: vi.fn(), cutSpineArt: vi.fn() }));
vi.mock("./discEngraver", () => engraver);

const size = { width: 300, height: 200 };
const revoke = vi.fn();
let made = 0;
beforeEach(() => {
  vi.resetModules();
  made = 0;
  revoke.mockReset();
  vi.stubGlobal(
    "URL",
    Object.assign(URL, { createObjectURL: () => `blob:${++made}`, revokeObjectURL: revoke })
  );
  engraver.readCover.mockReset().mockResolvedValue(new Uint8ClampedArray(4));
  engraver.cutSpineArt.mockReset().mockResolvedValue({ dark: new Blob(), light: new Blob() });
});

describe("一层书脊的画", () => {
  it("同一幅只刻一次；第一张封面读不出来就用下一张", async () => {
    const { engraveSpineArt } = await import("./spineArt");
    engraver.readCover.mockResolvedValueOnce(null);
    const [first, again] = await Promise.all([
      engraveSpineArt(["坏的", "好的"], size),
      engraveSpineArt(["坏的", "好的"], size),
    ]);
    expect(first).toEqual({ dark: "blob:1", light: "blob:2" });
    expect(again).toBe(first);
    expect(engraver.cutSpineArt).toHaveBeenCalledTimes(1);
  });

  it("都读不出来就没有画，不刻", async () => {
    const { engraveSpineArt } = await import("./spineArt");
    engraver.readCover.mockResolvedValue(null);
    expect(await engraveSpineArt(["坏的"], size)).toBeNull();
    expect(engraver.cutSpineArt).not.toHaveBeenCalled();
  });

  it("刻多了就丢掉最早的，释放内存", async () => {
    const { engraveSpineArt } = await import("./spineArt");
    for (let i = 0; i < 25; i++) await engraveSpineArt([`封面${i}`], size);
    await Promise.resolve();
    expect(revoke.mock.calls.flat()).toEqual(["blob:1", "blob:2"]);
  });
});
