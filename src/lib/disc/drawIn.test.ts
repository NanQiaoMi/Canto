import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const load = () => import("./drawIn");
beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

describe("isNewDisc", () => {
  it("skips the song that was already on when the app opened", async () => {
    const { isNewDisc } = await load();
    expect(isNewDisc("a", 0)).toBe(false);
    expect(isNewDisc("a", 5000)).toBe(false);
  });

  it("is true the first time only, but for both records shown at that moment", async () => {
    const { isNewDisc } = await load();
    isNewDisc("a", 0);
    expect(isNewDisc("b", 1000)).toBe(true);
    expect(isNewDisc("b", 1010)).toBe(true);
    expect(isNewDisc("b", 9000)).toBe(false);
  });
});

describe("drawIn", () => {
  const blankWith = () => {
    const animation = { pause: vi.fn(), play: vi.fn(), cancel: vi.fn() };
    const blank = document.createElement("span");
    blank.animate = vi.fn(() => animation) as never;
    return { blank, animation };
  };

  it("waits for the record, then plays once even if the record is cut again", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    const { drawIn } = await load();
    const { blank, animation } = blankWith();
    const draw = drawIn(blank)!;
    expect(animation.pause).toHaveBeenCalled();
    expect(animation.play).not.toHaveBeenCalled();
    draw.start();
    draw.start();
    expect(animation.play).toHaveBeenCalledTimes(1);
  });

  it("shows the record straight away when motion is reduced", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const { drawIn } = await load();
    const { blank } = blankWith();
    expect(drawIn(blank)).toBeNull();
    expect(blank.animate).not.toHaveBeenCalled();
  });
});
