import { useSyncExternalStore } from "react";
import { resolveThemeMode, useThemeStore } from "@/store/themeStore";

const noopSubscribe = () => () => undefined;

/** 白天 / 夜间：选“跟随系统”的人点一下，就固定成与当前相反的那种。 */
export function useDayNight(): { isNight: boolean; toggle: () => void } {
  const themeMode = useThemeStore((state) => state.themeMode);
  const setThemeMode = useThemeStore((state) => state.setThemeMode);
  // 跟随系统时结果取决于浏览器，服务端一律按白天输出
  const isNight = useSyncExternalStore(
    noopSubscribe,
    () => resolveThemeMode(themeMode) === "dark",
    () => false
  );
  return { isNight, toggle: () => setThemeMode(isNight ? "light" : "dark") };
}
