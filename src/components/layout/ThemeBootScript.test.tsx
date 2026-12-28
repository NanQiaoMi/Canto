// S6-7：首帧主题引导。SSR 固定输出 light，内联脚本在 hydration 之前按 ui-store-v2 的
// themeMode 切 class，避免刷新时颜色闪一下。
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DAY_FIRST_KEY,
  THEME_BOOT_SCRIPT,
  THEME_BOOT_STORAGE_KEY,
  ThemeBootScript,
} from "./ThemeBootScript";

/** 模拟浏览器在解析 <head> 时同步执行内联脚本（jsdom 不会执行 SSR 字符串）。 */
function runBootScript() {
  new Function(THEME_BOOT_SCRIPT)();
}

describe("ThemeBootScript (S6-7)", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = "light"; // 服务端默认
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query === "(prefers-color-scheme: dark)",
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.className = "";
    vi.unstubAllGlobals();
  });

  it("renders a synchronous inline script for the <head>", () => {
    const html = renderToStaticMarkup(<ThemeBootScript />);

    expect(html).toContain('id="theme-boot"');
    expect(html).toContain("localStorage");
    expect(html).not.toContain("--theme-primary");
  });

  const persist = (state: Record<string, unknown>) =>
    localStorage.setItem(THEME_BOOT_STORAGE_KEY, JSON.stringify({ state, version: 2 }));
  const isDark = () => document.documentElement.classList.contains("dark");

  it("keeps the server default light when nothing is persisted", () => {
    runBootScript();

    expect(isDark()).toBe(false);
    expect(document.documentElement.classList.contains("light")).toBe(true);
  });

  it("switches the old default dark to light once, keeping the rest of the payload", () => {
    persist({ themeMode: "dark", currentView: "player", isDynamicTheme: false });

    runBootScript();

    expect(isDark()).toBe(false);
    expect(localStorage.getItem(DAY_FIRST_KEY)).toBe("1");
    expect(JSON.parse(localStorage.getItem(THEME_BOOT_STORAGE_KEY)!)).toEqual({
      state: { themeMode: "light", currentView: "player", isDynamicTheme: false },
      version: 2,
    });
  });

  it("respects dark once the user has chosen it in the new version", () => {
    runBootScript();
    persist({ themeMode: "dark" });

    runBootScript();

    expect(isDark()).toBe(true);
    expect(localStorage.getItem(THEME_BOOT_STORAGE_KEY)).toContain('"themeMode":"dark"');
  });

  it("resolves auto with prefers-color-scheme", () => {
    localStorage.setItem(
      THEME_BOOT_STORAGE_KEY,
      JSON.stringify({ state: { themeMode: "auto" }, version: 2 })
    );

    runBootScript();

    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("falls back to light on a corrupt payload instead of throwing", () => {
    localStorage.setItem(THEME_BOOT_STORAGE_KEY, "{not-json");

    expect(() => runBootScript()).not.toThrow();
    expect(isDark()).toBe(false);
  });
});
