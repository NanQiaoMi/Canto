import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prepareFlight } from "./stageFlight";

/** jsdom 没有动画：记下每一段，由测试决定什么时候放完 */
const played: { onfinish: (() => void) | null }[] = [];
let root: HTMLElement;

const put = (id: string | null) => {
  root.querySelector("[data-set]")?.remove();
  if (!id) return;
  root
    .querySelector("[data-stage]")!
    .insertAdjacentHTML(
      "beforeend",
      `<section data-set><div data-curtain><h3 data-name>${id}</h3><p></p></div><div data-cover></div></section>`
    );
};
const go = (from: string | null, to: string | null) => {
  const run = prepareFlight(root, from, to);
  put(to);
  run?.();
};
const finish = () => played.splice(0).forEach(({ onfinish }) => onfinish?.());
const ghosts = () => root.querySelector("[data-ghosts]")!.children.length;

beforeEach(() => {
  document.body.innerHTML = `<div id="root"><div data-stage><div data-ghosts></div></div>
    <div data-shelves><i data-record="a"></i><i data-record="b"></i><i data-record="c"></i></div></div>`;
  root = document.querySelector("#root")!;
  Element.prototype.animate = vi.fn(() => {
    const animation = { onfinish: null };
    played.push(animation);
    return animation as unknown as Animation;
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 100, 100)
  );
  put("a");
});
afterEach(() => {
  played.length = 0;
  delete (Element.prototype as Partial<Element>).animate;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("展台换张", () => {
  it("换一张：旧的留个影子飞回去，放完就拿走", () => {
    go("a", "b");
    expect(ghosts()).toBe(2);
    finish();
    expect(ghosts()).toBe(0);
    expect(root.querySelector("[data-name]")?.textContent).toBe("b");
  });

  it("连着点不留残影，放回去也一样", () => {
    go("a", "b");
    go("b", "c");
    go("c", "a");
    finish();
    expect(ghosts()).toBe(0);
    go("a", "b");
    go("b", null);
    finish();
    expect(ghosts()).toBe(0);
    expect(root.querySelector("[data-set]")).toBeNull();
  });

  it("要求减少动态时直接换", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    expect(prepareFlight(root, "a", "b")).toBeNull();
  });
});
