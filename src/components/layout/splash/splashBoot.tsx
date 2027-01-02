/**
 * 开屏首帧前引导（与 ThemeBootScript 同一模式：<head> 内同步执行，先于 body 首帧）。
 *
 * 「播不播」必须在首帧前决定，避免工具窗闪现。要播就每次都播完整版，不因刷新而缩短。
 * 实际动画播放时钟由 CantoSplashScreen 在水合挂载后锚定并解除暂停，避免冷启动/开发模式
 * 漫长水合把开屏时长吃掉。脚本只写两样东西：
 * - html[data-canto-splash] = full | off（CSS 据此隐藏开屏）
 * - html[data-canto-splash-t0] = 引导脚本执行时间戳（用于诊断记录）
 */

export const SPLASH_MODE_ATTR = "data-canto-splash";
export const SPLASH_T0_ATTR = "data-canto-splash-t0";

export type SplashMode = "full" | "off";

/** 只有首页播开屏；曲库、桌面歌词窗口和打不开的网址都不播 */
export function isSplashBypassed(search: string, pathname: string): boolean {
  return /[?&]desktop-lyrics=true(&|$)/.test(search) || !/^\/?(index\.html)?$/.test(pathname);
}

export const SPLASH_BOOT_SCRIPT = `(function () {
  try {
    var root = document.documentElement;
    var mode = "full";
    var search = window.location.search || "";
    var path = window.location.pathname || "";
    if (/[?&]desktop-lyrics=true(&|$)/.test(search) || !/^\\/?(index\\.html)?$/.test(path)) {
      mode = "off";
    }
    root.setAttribute("${SPLASH_MODE_ATTR}", mode);
    root.setAttribute("${SPLASH_T0_ATTR}", String(Math.round(window.performance.now())));
  } catch (error) {
    /* 保持完整版 */
  }
})();`;

/** 组件侧读取引导结果；脚本没跑（测试、脚本被拦截）时按 URL 兜底 */
export function readSplashMode(root: HTMLElement, location: Location): SplashMode {
  const attr = root.getAttribute(SPLASH_MODE_ATTR);
  if (attr === "full" || attr === "off") return attr;
  return isSplashBypassed(location.search, location.pathname) ? "off" : "full";
}

/** 行内同步脚本：必须渲染在 <head>。 */
export function CantoSplashBootScript() {
  return <script id="canto-splash-boot" dangerouslySetInnerHTML={{ __html: SPLASH_BOOT_SCRIPT }} />;
}
