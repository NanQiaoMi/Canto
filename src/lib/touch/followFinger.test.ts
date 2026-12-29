import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { followFinger, isTakenByContent, type SwipeWay } from "./followFinger";
import { touch } from "./touchForTest";

describe("followFinger", () => {
  let box: HTMLElement;
  let way: SwipeWay | null;
  const onMove = vi.fn();
  const onEnd = vi.fn();
  let stop: () => void;

  beforeEach(() => {
    box = document.createElement("div");
    document.body.append(box);
    way = "right";
    stop = followFinger(box, { way: () => way, onMove, onEnd });
  });
  afterEach(() => {
    stop();
    box.remove();
    vi.clearAllMocks();
  });

  it("方向对了才接手，从接手处开始算距离，并拦下页面滚动", () => {
    touch(box, "start", 100, 100, 0);
    expect(touch(box, "move", 104, 100, 10).defaultPrevented).toBe(false);
    expect(touch(box, "move", 112, 102, 20).defaultPrevented).toBe(true);
    touch(box, "move", 172, 102, 60);
    expect(onMove.mock.calls.map(([offset]) => offset)).toEqual([0, 60]);
    touch(box, "end", 172, 102, 70);
    expect(onEnd).toHaveBeenCalledWith(60, 1.5);
  });

  it("竖着划、反着划、两根手指都放手不管", () => {
    touch(box, "start", 100, 100, 0);
    touch(box, "move", 105, 140, 10);
    touch(box, "move", 200, 140, 20);
    touch(box, "end", 200, 140, 30);
    touch(box, "start", 100, 100, 40);
    touch(box, "move", 60, 100, 50);
    touch(box, "end", 60, 100, 60);
    expect(onMove).not.toHaveBeenCalled();
    expect(onEnd).not.toHaveBeenCalled();
  });

  it("停住再松手不算甩", () => {
    touch(box, "start", 0, 0, 0);
    touch(box, "move", 10, 0, 10);
    touch(box, "move", 60, 0, 30);
    touch(box, "end", 60, 0, 400);
    expect(onEnd).toHaveBeenCalledWith(50, 0);
  });

  it("被系统打断时按没划处理", () => {
    touch(box, "start", 0, 0, 0);
    touch(box, "move", 50, 0, 10);
    touch(box, "cancel", 50, 0, 20);
    expect(onEnd).toHaveBeenCalledWith(0, 0);
  });

  it("滑块、可拖曲线和没滚到头的列表留给它们自己", () => {
    box.innerHTML =
      '<input type="range" /><i style="touch-action: none"></i><ul><li></li></ul><b></b>';
    const list = box.querySelector("ul")!;
    const pick = (selector: string) => box.querySelector(selector)!;
    expect(isTakenByContent(pick("input"), box, "right")).toBe(true);
    expect(isTakenByContent(pick("i"), box, "down")).toBe(true);
    expect(isTakenByContent(pick("b"), box, "down")).toBe(false);
    expect(isTakenByContent(pick("li"), box, "down")).toBe(false);
    list.scrollTop = 40;
    expect(isTakenByContent(pick("li"), box, "down")).toBe(true);
    expect(isTakenByContent(pick("li"), box, "right")).toBe(false);
  });
});
