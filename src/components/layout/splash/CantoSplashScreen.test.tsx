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
import { SPLASH_CAPTION } from "./splashComposition";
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

describe("CantoSplashScreen", () => {
  let container: HTMLDivElement;
  let root: Root;

  const splash = () => container.querySelector<HTMLElement>('[data-testid="canto-splash-screen"]');
  const render = () => {
    act(() => {
      root.render(<CantoSplashScreen />);
    });
  };
  /** 开屏隔一帧才开跑：先等一帧空闲，再在下一帧启动 */
  const nextFrame = () => {
    act(() => {
      vi.advanceTimersToNextFrame();
    });
  };
  const mount = () => {
    render();
    nextFrame();
    nextFrame();
  };
  const advance = (ms: number) => {
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  };

  /** 从头推进到退场时刻；分两步是为了让 React 先进入 reveal 阶段 */
  const advanceToExit = (offsetMs = 0) => {
    advance(SPLASH_TIMING.revealMs);
    advance(SPLASH_TIMING.fullMs - SPLASH_TIMING.revealMs + offsetMs);
  };
  /** 主动跳过后，等底下的主界面画好（连续流畅）才离开 */
  const waitForReveal = () => advance(SPLASH_TIMING.settledMs + 40);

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
    resetRoot();
    sessionStorage.clear();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    resetRoot();
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("plays the full composition, then peels the sheet away and unmounts", () => {
    mount();
    expect(splash()?.dataset.phase).toBe("playing");
    expect(splash()?.dataset.armed).toBe("true");
    expect(splash()?.textContent).toContain("CANTO");

    advance(SPLASH_TIMING.revealMs - 1);
    expect(splash()?.dataset.phase).toBe("playing");
    // 徽标静止后先放出主界面绘制，画面仍是完整构图
    advance(1);
    expect(splash()?.dataset.phase).toBe("reveal");
    advance(SPLASH_TIMING.fullMs - SPLASH_TIMING.revealMs - 1);
    expect(splash()?.dataset.phase).toBe("reveal");

    advance(1);
    expect(splash()?.dataset.phase).toBe("split");
    expect(container.querySelectorAll('[data-testid="canto-splash-sheet"]')).toHaveLength(1);
    // 揭开的是一张空白纸面；完整徽标只有一份，且不含过渡元素
    expect(splash()?.querySelectorAll('[data-part="emblem"]')).toHaveLength(1);
    expect(splash()?.querySelectorAll("circle")).toHaveLength(0);
    // 终态只留徽标、字标、副标题
    expect(splash()?.textContent).toBe(`CANTO${SPLASH_CAPTION}`);

    advance(SPLASH_TIMING.splitExitMs);
    expect(splash()).toBeNull();
  });

  it("fades instead of splitting when skipped before the crescent has formed", () => {
    mount();
    advance(SPLASH_TIMING.splitReadyMs - 100);
    act(() => {
      splash()?.click();
    });
    waitForReveal();
    expect(splash()?.dataset.phase).toBe("fade");
    advance(SPLASH_TIMING.fadeExitMs);
    expect(splash()).toBeNull();
  });

  it("splits when a key is pressed after the crescent has formed", () => {
    mount();
    advance(SPLASH_TIMING.splitReadyMs + 10);
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    waitForReveal();
    expect(splash()?.dataset.phase).toBe("split");
  });

  it("ignores repeated skips once the exit has started", () => {
    mount();
    advance(SPLASH_TIMING.splitReadyMs + 10);
    act(() => splash()?.click());
    act(() => splash()?.click());
    waitForReveal();
    act(() => splash()?.click());
    advance(SPLASH_TIMING.splitExitMs);
    expect(splash()).toBeNull();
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
    expect(splash()?.dataset.armed).toBeUndefined();
    nextFrame();
    expect(splash()?.dataset.armed).toBe("true");
  });

  it("restarts from frame zero when the first frames stall on a cold start", () => {
    const stalledMs = 600;
    render();
    nextFrame();
    // 起跑后的下一帧晚了 600ms 才画出来
    vi.spyOn(window, "requestAnimationFrame").mockImplementationOnce((callback) =>
      window.setTimeout(() => callback(performance.now()), stalledMs)
    );
    nextFrame();
    expect(splash()?.dataset.armed).toBe("true");
    const animation = { currentTime: stalledMs };
    splash()!.getAnimations = () => [animation as unknown as Animation];
    advance(stalledMs);
    expect(animation.currentTime).toBe(0);

    advanceToExit(-1);
    expect(splash()?.dataset.phase).toBe("reveal");
    advance(1);
    expect(splash()?.dataset.phase).toBe("split");
  });

  it("stops waiting for smooth frames after the limit on a slow machine", () => {
    // 每一帧都要 200ms：不能一直倒回开头
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => window.clearTimeout(id));
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) =>
      window.setTimeout(() => callback(performance.now()), 200)
    );
    render();
    advance(2 * (SPLASH_TIMING.settleLimitMs + 200) + SPLASH_TIMING.revealMs);
    expect(splash()?.dataset.phase).toBe("reveal");
    advance(SPLASH_TIMING.revealLimitMs + 200);
    expect(splash()?.dataset.phase).toBe("split");
  });

  it("is not cut short by held keys, modifiers or shortcuts", () => {
    mount();
    advance(1000);
    const ignored: KeyboardEventInit[] = [
      { key: "F5", repeat: true },
      { key: "Control", ctrlKey: true },
      { key: "Shift", shiftKey: true },
      { key: "r", ctrlKey: true },
    ];
    act(() => {
      ignored.forEach((init) => window.dispatchEvent(new KeyboardEvent("keydown", init)));
    });
    expect(splash()?.dataset.phase).toBe("playing");
    advance(SPLASH_TIMING.revealMs - 1000);
    advance(SPLASH_TIMING.fullMs - SPLASH_TIMING.revealMs - 1);
    expect(splash()?.dataset.phase).toBe("reveal");
    advance(1);
    expect(splash()?.dataset.phase).toBe("split");
  });

  it("still plays the full visible duration after a 3s slow hydration delay", () => {
    document.documentElement.setAttribute(SPLASH_MODE_ATTR, "full");
    document.documentElement.setAttribute(SPLASH_T0_ATTR, String(Math.round(performance.now())));
    // 模拟冷启动 / Next.js 开发模式下长达 3.5 秒的水合延迟
    advance(3500);
    mount();

    expect(splash()?.dataset.phase).toBe("playing");
    expect(splash()?.dataset.armed).toBe("true");

    // 即使 boot t0 早在 3.5s 前就打下，挂载后仍应完整播完 fullMs
    advanceToExit(-1);
    expect(splash()?.dataset.phase).toBe("reveal");
    advance(1);
    expect(splash()?.dataset.phase).toBe("split");
  });

  it("holds a static frame and fades under reduced motion", () => {
    stubReducedMotion(true);
    mount();
    advance(SPLASH_TIMING.reducedHoldMs);
    waitForReveal();
    expect(splash()?.dataset.phase).toBe("fade");
  });

  describe("handing the emblem over to the home logo", () => {
    const rect = (left: number, top: number, width: number) =>
      ({ left, top, width, height: width, right: left + width, bottom: top + width }) as DOMRect;
    let home: HTMLDivElement;

    const playThrough = (homeRect: DOMRect) => {
      home = document.createElement("div");
      home.setAttribute("data-canto-home-logo", "");
      home.innerHTML = "<svg></svg>";
      home.querySelector("svg")!.getBoundingClientRect = () => homeRect;
      document.body.appendChild(home);
      mount();
      splash()!.querySelector('[data-part="emblem"]')!.getBoundingClientRect = () =>
        rect(300, 250, 400);
      advanceToExit();
      expect(splash()?.dataset.phase).toBe("split");
    };
    afterEach(() => home.remove());

    it("flies the emblem exactly onto the home logo when it is on screen", () => {
      playThrough(rect(40, 20, 20));
      expect(splash()?.dataset.flight).toBe("home-logo");
      expect(splash()?.style.getPropertyValue("--fly-x")).toBe("-260px");
      expect(splash()?.style.getPropertyValue("--fly-y")).toBe("-230px");
      expect(splash()?.style.getPropertyValue("--fly-s")).toBe("0.05");

      const bounce = vi.fn();
      home.querySelector("svg")!.animate = bounce;
      advance(SPLASH_TIMING.splitExitMs - 1);
      expect(bounce).not.toHaveBeenCalled();
      advance(1);
      expect(splash()).toBeNull();
      expect(bounce).toHaveBeenCalledTimes(1);
    });

    it("lands the wordmark rule exactly on the home progress bar", () => {
      const bar = document.createElement("div");
      bar.setAttribute("data-canto-home-rule", "");
      const box = (left: number, top: number, width: number, height: number) =>
        ({ left, top, width, height, right: left + width, bottom: top + height }) as DOMRect;
      bar.getBoundingClientRect = () => box(500, 300, 400, 10);
      document.body.appendChild(bar);
      home = document.createElement("div");
      mount();
      splash()!.querySelector('[data-part="underline"]')!.getBoundingClientRect = () =>
        box(450, 320, 200, 20);
      advanceToExit();
      const { style } = container.querySelector<HTMLElement>('[data-testid="canto-splash-rule"]')!;
      expect(style.left).toBe("450px");
      expect(style.getPropertyValue("--rule-x")).toBe("50px");
      expect(style.getPropertyValue("--rule-y")).toBe("-20px");
      expect(style.getPropertyValue("--rule-sx")).toBe("2");
      expect(style.getPropertyValue("--rule-sy")).toBe("0.5");
      bar.remove();
    });

    it("fades the emblem in place when the home logo is off screen", () => {
      playThrough(rect(-80, 20, 20));
      expect(splash()?.dataset.flight).toBeUndefined();
      const bounce = vi.fn();
      home.querySelector("svg")!.animate = bounce;
      advance(SPLASH_TIMING.splitExitMs);
      expect(splash()).toBeNull();
      expect(bounce).not.toHaveBeenCalled();
    });
  });

  it("waits for the main UI to finish painting before leaving", () => {
    mount();
    advance(SPLASH_TIMING.revealMs - 1);
    // 主界面第一次绘制占住 900ms，期间没有任何一帧
    vi.spyOn(window, "requestAnimationFrame").mockImplementationOnce((callback) =>
      window.setTimeout(() => callback(performance.now()), 900)
    );
    advance(1);
    advance(900);
    expect(splash()?.dataset.phase).toBe("reveal");
    waitForReveal();
    expect(splash()?.dataset.phase).toBe("split");
  });

  it("restarts the exit when its first frames stall", () => {
    mount();
    advance(SPLASH_TIMING.revealMs);
    advance(SPLASH_TIMING.fullMs - SPLASH_TIMING.revealMs - 1);
    const stalledMs = 150;
    vi.spyOn(window, "requestAnimationFrame").mockImplementationOnce((callback) =>
      window.setTimeout(() => callback(performance.now()), stalledMs)
    );
    advance(1);
    expect(splash()?.dataset.phase).toBe("split");
    const animation = { currentTime: stalledMs };
    splash()!.getAnimations = () => [animation as unknown as Animation];
    advance(stalledMs);
    expect(animation.currentTime).toBe(0);
    // 重来之后仍播满整段退场
    advance(SPLASH_TIMING.splitExitMs - 1);
    expect(splash()).not.toBeNull();
    advance(1);
    expect(splash()).toBeNull();
  });

  it("draws the final emblem with exactly the Logo geometry and stays paused in SSR", () => {
    const markup = renderToStaticMarkup(<CantoSplashScreen />);
    expect(markup).not.toContain('data-armed="true"');
    const drawn = pathsIn(markup);
    EMBLEM_PATHS.forEach((d) => expect(drawn).toContain(d));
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
