import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useCoverTravel } from "./useCoverTravel";

describe("useCoverTravel", () => {
  let host: HTMLDivElement;
  let root: Root;
  let travel: ReturnType<typeof useCoverTravel>;
  let finish: () => void;
  /** 拍旧画面和换页时，那一格封面叫什么 */
  let names: string[];
  const cover = () => host.querySelector<HTMLElement>("[data-playlist-cover]")!;
  const nameOf = () => cover().style.viewTransitionName ?? "";
  function Card() {
    travel = useCoverTravel();
    return (
      <div>
        <i data-playlist-cover />
      </div>
    );
  }

  beforeEach(async () => {
    names = [];
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    Object.assign(document, {
      startViewTransition: (update: () => void) => {
        names.push(nameOf());
        update();
        names.push(nameOf());
        const finished = new Promise<void>((resolve) => (finish = resolve));
        return { ready: Promise.resolve(), finished, skipTransition: vi.fn() };
      },
    });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root.render(<Card />));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    Reflect.deleteProperty(document, "startViewTransition");
    vi.unstubAllGlobals();
  });

  it("去时从点中的封面出发，回来时落回那一格，之后不留记号", async () => {
    const show = vi.fn();
    const hide = vi.fn();
    await act(async () => travel.open(host.firstElementChild!, show));
    expect(names).toEqual(["canto-playlist-cover", ""]);
    await act(async () => finish());
    names = [];
    await act(async () => travel.close(hide));
    expect(names).toEqual(["", "canto-playlist-cover"]);
    await act(async () => finish());
    expect(nameOf()).toBe("");
    expect(show).toHaveBeenCalledTimes(1);
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it("减少动态效果时照常打开和关闭", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const show = vi.fn();
    const hide = vi.fn();
    travel.open(host.firstElementChild!, show);
    travel.close(hide);
    expect(show).toHaveBeenCalledTimes(1);
    expect(hide).toHaveBeenCalledTimes(1);
    expect(names).toEqual([]);
  });
});
