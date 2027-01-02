import React, { act } from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Logo } from "../Logo";
import { CANTO_STAR_NODE_PATHS, CANTO_TAPERED_ORBIT_PATHS } from "../cantoEmblemGeometry";
import { CANTO_CRESCENT_PATH, CANTO_SPEARS } from "../cantoEmblemPaths";
import { CantoSplashScreen } from "./CantoSplashScreen";
import {
  CantoSplashBootScript,
  SPLASH_BOOT_SCRIPT,
  SPLASH_MODE_ATTR,
  SPLASH_T0_ATTR,
  isSplashBypassed,
} from "./splashBoot";
import { SPLASH_EMBLEM_PATHS } from "./splashPainter";
import { SPLASH_TIMING } from "./splashTimeline";

const EMBLEM_PATHS = [
  CANTO_TAPERED_ORBIT_PATHS.outer,
  CANTO_TAPERED_ORBIT_PATHS.inner,
  CANTO_CRESCENT_PATH,
  ...CANTO_SPEARS.map((s) => s.d),
  ...CANTO_STAR_NODE_PATHS.map((s) => s.d),
];

function pathsIn(markup: string): string[] {
  return Array.from(markup.matchAll(/<path[^>]*\sd="([^"]+)"/g), (m) => m[1]);
}

function runBootScript() {
  new Function(SPLASH_BOOT_SCRIPT)();
}

function resetRoot() {
  const html = document.documentElement;
  html.removeAttribute(SPLASH_MODE_ATTR);
  html.removeAttribute(SPLASH_T0_ATTR);
}

function stubReducedMotion(reduced: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduced && query.includes("prefers-reduced-motion"),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

/** jsdom 没有画布：什么都接、什么都不画，只够让开屏走完 */
function stubCanvas() {
  const context = new Proxy({} as Record<string, unknown>, {
    get: (target, key: string) =>
      key === "measureText"
        ? () => ({ width: 10, fontBoundingBoxAscent: 16, fontBoundingBoxDescent: 4 })
        : (target[key] ?? (() => undefined)),
    set: (target, key: string, value) => {
      target[key] = value;
      return true;
    },
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
  vi.stubGlobal("Path2D", class {});
}

const FRAME = 16;
const box = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect;

describe("CantoSplashScreen", () => {
  let container: HTMLDivElement;
  let home: HTMLDivElement;
  let root: Root;

  const splash = () => container.querySelector<HTMLElement>('[data-testid="canto-splash-screen"]');
  const phase = () => splash()?.dataset.phase;
  const render = () => act(() => root.render(<CantoSplashScreen />));
  const nextFrame = () => act(() => void vi.advanceTimersToNextFrame());
  const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
  const mount = () => {
    render();
    nextFrame();
    nextFrame();
  };
  /** 一直走到某个阶段（null 是已经卸载），返回花了多久 */
  const runUntil = (target: string | null, limitMs = 8000) => {
    const from = performance.now();
    while ((phase() ?? null) !== target) {
      if (performance.now() - from > limitMs) throw new Error(`stuck in ${phase()}`);
      nextFrame();
    }
    return performance.now() - from;
  };
  const press = (init: KeyboardEventInit) =>
    act(() => void window.dispatchEvent(new KeyboardEvent("keydown", init)));

  /** 首页和左上角 logo 的替身 */
  const showHome = (logoBox = box(77, 20, 36, 36)) => {
    home.innerHTML = `
      <header><div>
        <button data-canto-home-logo><div><svg></svg></div><span>CANTO</span></button>
        <nav></nav>
      </div></header>
      <div data-canto-home>
        <div data-fly="field"></div><button data-fly="disc"></button>
        <div data-fly="home-side">
          <h1 data-fly="title" style="font-size: 96px;">稻香</h1>
          <div data-canto-home-rule></div><p></p>
        </div>
      </div>`;
    // jsdom 的 Range 不能量位置
    Range.prototype.getBoundingClientRect ??= () => box(123, 24, 16, 28);
    home.querySelector("[data-canto-home]")!.getBoundingClientRect = () => box(0, 0, 1000, 700);
    home.querySelector("svg")!.getBoundingClientRect = () => logoBox;
    home.querySelector("span")!.getBoundingClientRect = () => box(123, 24, 90, 28);
  };

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "clearTimeout",
        "performance",
        "requestAnimationFrame",
        "cancelAnimationFrame",
      ],
    });
    stubReducedMotion(false);
    stubCanvas();
    resetRoot();
    home = document.createElement("div");
    container = document.createElement("div");
    document.body.append(container, home);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    home.remove();
    resetRoot();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("plays in full, turns into the home page and leaves no trace on it", () => {
    showHome();
    const before = home.innerHTML;
    mount();
    expect(phase()).toBe("playing");
    expect(splash()?.dataset.armed).toBe("true");

    const played = runUntil("reveal");
    expect(Math.abs(played - SPLASH_TIMING.stillMs)).toBeLessThanOrEqual(2 * FRAME);
    const held = runUntil("home");
    expect(Math.abs(played + held - SPLASH_TIMING.handoffMs)).toBeLessThanOrEqual(3 * FRAME);

    // 真 logo 先藏着，由飞过来的那一枚接上；歌名从横线后面升起
    const logo = home.querySelector<HTMLElement>("[data-canto-home-logo] > div")!;
    const title = home.querySelector<HTMLElement>("h1")!;
    expect(logo.style.opacity).toBe("0");
    expect(title.style.clipPath).not.toBe("");
    expect(title.style.fontSize).toBe("96px");

    const left = runUntil(null);
    const expected = SPLASH_TIMING.endMs - SPLASH_TIMING.handoffMs;
    expect(Math.abs(left - expected)).toBeLessThanOrEqual(2 * FRAME);
    expect(home.innerHTML).toBe(before);
  });

  it.each([
    ["there is no logo on screen", () => undefined],
    ["the home logo is off screen", () => showHome(box(-80, 20, 36, 36))],
  ])("fades out when %s", (_, arrange) => {
    arrange();
    mount();
    runUntil("fade");
    expect(home.querySelectorAll('[style*="opacity"]')).toHaveLength(0);
    expect(runUntil(null)).toBeLessThanOrEqual(SPLASH_TIMING.fadeMs + 2 * FRAME);
  });

  it("flies to the logo on other pages too, since the player reopens where it was left", () => {
    showHome();
    home.querySelector("[data-canto-home]")!.remove();
    const before = home.innerHTML;
    mount();
    runUntil("home");
    expect(home.querySelector<HTMLElement>("[data-canto-home-logo] > div")!.style.opacity).toBe(
      "0"
    );
    runUntil(null);
    expect(home.innerHTML).toBe(before);
  });

  it("still flies when display scaling makes the page a fraction wider than the window", () => {
    showHome();
    const { innerWidth, innerHeight } = window;
    home.querySelector("[data-canto-home]")!.getBoundingClientRect = () =>
      box(0, 0, innerWidth + 0.33, innerHeight + 0.33);
    mount();
    runUntil("home");
  });

  it("waits for the song list instead of fading while the home page is still empty", () => {
    home.innerHTML = '<div data-canto-home="pending"></div>';
    mount();
    runUntil("reveal");
    advance(SPLASH_TIMING.handoffMs - SPLASH_TIMING.stillMs + 600);
    expect(phase()).toBe("reveal");
    showHome();
    runUntil("home");
  });

  it("does not wait for the song list forever", () => {
    home.innerHTML = '<div data-canto-home="pending"></div>';
    mount();
    runUntil("reveal");
    expect(runUntil("fade")).toBeLessThanOrEqual(SPLASH_TIMING.revealLimitMs + 2 * FRAME);
  });

  it.each([100, 900, 1800, 2400])("fast-forwards the flight when skipped at %i ms", (at) => {
    showHome();
    mount();
    advance(at);
    press({ key: "Escape" });
    act(() => splash()?.click());
    expect(runUntil("home") + runUntil(null)).toBeLessThan(600);
  });

  it("is not cut short by held keys, modifiers or shortcuts", () => {
    showHome();
    mount();
    advance(1000);
    press({ key: "F5", repeat: true });
    press({ key: "Control", ctrlKey: true });
    press({ key: "Shift", shiftKey: true });
    press({ key: "r", ctrlKey: true });
    expect(runUntil("reveal")).toBeGreaterThan(SPLASH_TIMING.stillMs - 1000 - 3 * FRAME);
  });

  it("does not play in the desktop-lyrics window", () => {
    document.documentElement.setAttribute(SPLASH_MODE_ATTR, "off");
    mount();
    advance(0);
    expect(splash()).toBeNull();
  });

  it("does not start until the page has actually painted", () => {
    render();
    expect(splash()?.dataset.armed).toBeUndefined();
    nextFrame();
    nextFrame();
    expect(splash()?.dataset.armed).toBe("true");
  });

  it("pauses instead of jumping ahead when one frame stalls", () => {
    showHome();
    mount();
    const stalledMs = 600;
    vi.spyOn(window, "requestAnimationFrame").mockImplementationOnce((callback) =>
      window.setTimeout(() => callback(performance.now()), stalledMs)
    );
    nextFrame();
    const played = runUntil("reveal");
    expect(played).toBeGreaterThan(SPLASH_TIMING.stillMs + stalledMs - 100);
  });

  it("still finishes on time on a machine where every frame is slow", () => {
    showHome();
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => window.clearTimeout(id));
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) =>
      window.setTimeout(() => callback(performance.now()), 200)
    );
    render();
    advance(SPLASH_TIMING.warmupLimitMs + SPLASH_TIMING.revealLimitMs + SPLASH_TIMING.endMs + 1500);
    expect(splash()).toBeNull();
  });

  it("holds a static frame and fades under reduced motion", () => {
    stubReducedMotion(true);
    showHome();
    mount();
    const held = runUntil("reveal");
    expect(Math.abs(held - SPLASH_TIMING.reducedHoldMs)).toBeLessThanOrEqual(2 * FRAME);
    runUntil("fade");
  });

  it("goes straight to the home page when the window is resized mid-flight", () => {
    showHome();
    const before = home.innerHTML;
    mount();
    runUntil("home");
    advance(100);
    act(() => void window.dispatchEvent(new Event("resize")));
    expect(splash()).toBeNull();
    expect(home.innerHTML).toBe(before);
  });

  it("gets out of the way when drawing fails", () => {
    showHome();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      setTransform: () => {
        throw new Error("no canvas");
      },
    } as never);
    mount();
    nextFrame();
    expect(splash()).toBeNull();
  });

  it("cleans up the home page if it is unmounted mid-flight", () => {
    showHome();
    const before = home.innerHTML;
    mount();
    runUntil("home");
    advance(100);
    act(() => root.render(null));
    expect(home.innerHTML).toBe(before);
  });

  it("draws the emblem with exactly the Logo geometry and stays paused in SSR", () => {
    expect([...SPLASH_EMBLEM_PATHS].sort()).toEqual([...EMBLEM_PATHS].sort());
    expect(renderToStaticMarkup(<CantoSplashScreen />)).not.toContain("data-armed");
  });
});

describe("splash boot script", () => {
  beforeEach(() => {
    resetRoot();
    sessionStorage.clear();
  });

  afterEach(() => {
    resetRoot();
    sessionStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  it("renders as an inline <head> script", () => {
    const html = renderToStaticMarkup(<CantoSplashBootScript />);
    expect(html).toContain('id="canto-splash-boot"');
    expect(html).toContain(SPLASH_MODE_ATTR);
  });

  it("plays the full splash on every load, including refreshes in the same session", () => {
    const html = document.documentElement;
    for (let load = 0; load < 3; load++) {
      resetRoot();
      runBootScript();
      expect(html.getAttribute(SPLASH_MODE_ATTR)).toBe("full");
      expect(html.getAttribute(SPLASH_T0_ATTR)).toMatch(/^\d+$/);
    }
  });

  it("turns the splash off for tool windows", () => {
    window.history.replaceState(null, "", "/?desktop-lyrics=true");
    runBootScript();
    expect(document.documentElement.getAttribute(SPLASH_MODE_ATTR)).toBe("off");
    expect(isSplashBypassed("", "/data-manager/tracks")).toBe(true);
    expect(isSplashBypassed("?desktop-lyrics=false", "/")).toBe(false);
    expect(isSplashBypassed("", "/index.html")).toBe(false);
    window.history.replaceState(null, "", "/nope");
    runBootScript();
    expect(document.documentElement.getAttribute(SPLASH_MODE_ATTR)).toBe("off");
    window.history.replaceState(null, "", "/");
    runBootScript();
    expect(document.documentElement.getAttribute(SPLASH_MODE_ATTR)).toBe("full");
  });
});

describe("brand asset parity", () => {
  const logoSvg = readFileSync(path.resolve(__dirname, "../../../../public/logo.svg"), "utf8");

  it("keeps public/logo.svg in sync with the shared emblem paths", () => {
    expect(pathsIn(logoSvg)).toEqual(EMBLEM_PATHS);
  });

  it("renders the same paths in Logo mark and tile variants", () => {
    const mark = renderToStaticMarkup(<Logo variant="mark" />);
    const tile = renderToStaticMarkup(<Logo variant="tile" />);
    expect(pathsIn(mark)).toEqual(EMBLEM_PATHS);
    expect(pathsIn(tile)).toEqual(EMBLEM_PATHS);
    expect(tile).toContain('transform="translate(14 14) scale(0.72)"');
  });
});
