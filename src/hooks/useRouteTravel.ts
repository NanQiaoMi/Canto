import { useCallback, useLayoutEffect } from "react";
import { useRouter } from "next/navigation";
import { canAnimate, changeScreen } from "@/lib/theme/screenChange";
import { markField } from "@/lib/theme/screenMarks";
import { getUiShellSnapshot, isAnyPanelOpen } from "@/store/actions/shellActions";

export type AppPath = "/" | "/data-manager";

/** 新页面迟迟没到就不等了：画面先放开，页面到了直接换上 */
const ARRIVAL_WAIT_MS = 700;

/** 正在去的那一页，到了就调用 arrive */
let heading: { path: AppPath; arrive: () => void } | null = null;

/**
 * 主页面和曲库是两个网址，顶栏和播放条各有一份。
 * 切换时画面停在旧样子，等新页面排好，再让两边同名的东西接上，看起来就是原地没动。
 */
export function useRouteTravel(): (path: AppPath) => void {
  const router = useRouter();
  return useCallback(
    (path) => {
      if (heading?.path === path) return;
      if (
        !canAnimate() ||
        isAnyPanelOpen() ||
        getUiShellSnapshot().currentView === "visualization"
      ) {
        router.push(path);
        return;
      }
      let arrive: () => void = () => undefined;
      const arrived = new Promise<void>((resolve) => (arrive = resolve));
      const trip = { path, arrive };
      heading = trip;
      markField("from");
      changeScreen(
        "travel",
        () => {
          router.push(path);
          const timer = setTimeout(arrive, ARRIVAL_WAIT_MS);
          return arrived.then(() => {
            clearTimeout(timer);
            if (heading === trip) heading = null;
          });
        },
        {
          onUpdated: () => markField("to"),
          to: path === "/data-manager" ? "library" : "stage",
        }
      );
    },
    [router]
  );
}

/** 每个网址的页面挂一次：告诉正在等的动画「到了」，并提前取好另一页 */
export function useRouteArrival(path: AppPath): void {
  const router = useRouter();
  useLayoutEffect(() => {
    if (heading?.path === path) heading.arrive();
  }, [path]);
  useLayoutEffect(() => {
    router.prefetch(path === "/" ? "/data-manager" : "/");
  }, [router, path]);
}
