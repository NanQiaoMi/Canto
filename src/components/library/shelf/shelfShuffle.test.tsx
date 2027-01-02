import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShelfShuffle } from "./shelfShuffle";

let root: Root;
let host: HTMLDivElement;
const moved: { id?: string; frames: Keyframe[] }[] = [];

/** 位置按在架子上的先后算，一张 40 宽 */
function Shelf({ order }: { order: string }) {
  const ref = { current: host };
  return (
    <>
      <ShelfShuffle order={order} rootRef={ref} />
      <div data-shelves>
        {[...order].map((id) => (
          <i key={id} data-record={id} />
        ))}
      </div>
    </>
  );
}
const show = (order: string) => act(async () => root.render(<Shelf order={order} />));

beforeEach(() => {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  moved.length = 0;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement
  ) {
    const at = [...(this.parentElement?.children ?? [])].indexOf(this);
    return new DOMRect(at * 40, 100, 40, 200);
  });
  Element.prototype.animate = vi.fn(function (this: HTMLElement, frames: Keyframe[]) {
    moved.push({ id: this.dataset.record, frames });
    return { finished: Promise.resolve() } as unknown as Animation;
  }) as unknown as Element["animate"];
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  delete (Element.prototype as Partial<Element>).animate;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("换排法时书脊走位", () => {
  it("每张从原来的地方走过去，走完恢复裁边", async () => {
    await show("abc");
    expect(moved).toHaveLength(0);
    await show("cab");
    expect(moved.map(({ id, frames }) => [id, frames[0].translate])).toEqual([
      ["c", "80px 0px"],
      ["a", "-40px 0px"],
      ["b", "-40px 0px"],
    ]);
    expect(host.querySelector("[data-shuffling]")).toBeNull();
  });

  it("要求减少动态时直接换", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    await show("abc");
    await show("cab");
    expect(moved).toHaveLength(0);
  });
});
