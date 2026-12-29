import { useEffect, useState } from "react";

/** off：没开，或页面不在眼前；refused：浏览器支持，但这次没给或中途收走了 */
export type WakeLockStatus = "on" | "off" | "unsupported" | "refused";

const isSupported = () => typeof navigator !== "undefined" && Boolean(navigator.wakeLock);

/** 开着的时候不让屏幕自己熄灭。切到别的页面时浏览器会收走，回来再要一次 */
export function useWakeLock(isActive: boolean): WakeLockStatus {
  const [status, setStatus] = useState<"on" | "off" | "refused">("off");

  useEffect(() => {
    if (!isActive || !isSupported()) return;
    let alive = true;
    let isAsking = false;
    // 正在要的时候页面藏起来又回来：等这次有结果，没拿到就再要
    let isStale = false;
    let lock: WakeLockSentinel | null = null;

    const ask = async () => {
      if (lock || isAsking || document.visibilityState !== "visible") return;
      isAsking = true;
      try {
        const given = await navigator.wakeLock.request("screen");
        if (!alive) {
          void given.release().catch(() => undefined);
          return;
        }
        // 等的时候页面可能又藏起来了，拿到手已经作废
        if (!given.released) {
          lock = given;
          given.addEventListener("release", () => {
            if (lock === given) lock = null;
            if (!alive) return;
            // 人还在看却被收走（比如省电模式），屏幕会熄，要当成没给
            setStatus(document.visibilityState === "visible" ? "refused" : "off");
          });
          setStatus("on");
        }
      } catch {
        if (alive) setStatus(document.visibilityState === "visible" ? "refused" : "off");
      } finally {
        isAsking = false;
      }
      if (alive && !lock && isStale) {
        isStale = false;
        void ask();
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState !== "visible") return;
      isStale = isAsking;
      void ask();
    };

    void ask();
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", handleVisibility);
      void lock?.release().catch(() => undefined);
      setStatus("off");
    };
  }, [isActive]);

  if (!isActive) return "off";
  return isSupported() ? status : "unsupported";
}
