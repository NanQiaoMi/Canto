/**
 * S6-7：首帧前主题引导（SSR 无闪烁）。
 *
 * 服务端固定输出 className="light"（白天），本脚本在 hydration 之前同步读 ui-store-v2（主题的唯一持久化 key，形状不变）里的 themeMode，
 * 把 html class 切成 dark/light；auto 按 prefers-color-scheme 解析。调色板本身由
 * globals.css 的 :root / :root.light 提供，不在这里写 --theme-* 变量（唯一写入方是
 * useThemeVars），所以脚本不需要序列化颜色，也不会与 hydration 抢写。
 *
 * 一次性切到白天：旧版本没有任何明暗开关，存下来的 "dark" 只是当时的默认值，不是用户选的。
 * 所以换新界面后第一次打开时把它改成 "light" 并记下标记；之后用户选什么就是什么。
 *
 * 读取失败（隐私模式 / 坏 JSON / SSR）时保留服务端默认 light，绝不抛错阻塞首屏。
 */
export const THEME_BOOT_STORAGE_KEY = "ui-store-v2";

/** 已经切过一次白天的标记（独立的小 key，不改 ui-store-v2 的形状） */
export const DAY_FIRST_KEY = "canto-day-first-v1";

export const THEME_BOOT_SCRIPT = `(function () {
  try {
    var raw = window.localStorage.getItem("${THEME_BOOT_STORAGE_KEY}");
    var mode = "light";
    var parsed = raw ? JSON.parse(raw) : null;
    if (parsed && parsed.state && parsed.state.themeMode) {
      if (parsed.state.themeMode === "dark" && !window.localStorage.getItem("${DAY_FIRST_KEY}")) {
        parsed.state.themeMode = "light";
        window.localStorage.setItem("${THEME_BOOT_STORAGE_KEY}", JSON.stringify(parsed));
      }
      mode = parsed.state.themeMode;
    }
    window.localStorage.setItem("${DAY_FIRST_KEY}", "1");
    if (mode === "auto") {
      mode = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    }
    var root = document.documentElement;
    root.classList.toggle("dark", mode === "dark");
    root.classList.toggle("light", mode === "light");
  } catch (error) {
    /* 保持服务端默认 light */
  }
})();`;

/** 行内同步脚本：必须渲染在 <head>，先于 body 首帧执行。 */
export function ThemeBootScript() {
  return <script id="theme-boot" dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />;
}
