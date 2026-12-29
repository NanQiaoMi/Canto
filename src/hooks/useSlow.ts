import { useEffect, useState } from "react";

/** 慢于这个时间才告诉用户在等；和 app/touch.css 的 .late 一致 */
export const SLOW_AFTER_MS = 300;

/** 忙了 0.3 秒还没完才算慢。很快做完的事不换图标、不换字，画面就不会闪 */
export function useSlow(isBusy: boolean): boolean {
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    if (!isBusy) return;
    const timer = setTimeout(() => setIsSlow(true), SLOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setIsSlow(false);
    };
  }, [isBusy]);
  return isBusy && isSlow;
}
