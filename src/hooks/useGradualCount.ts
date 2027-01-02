import { createContext, useContext, useEffect, useState } from "react";
import { whenScreenSettled } from "@/lib/theme/screenChange";

const ROWS_PER_BATCH = 20;

/** 切走后还留着的分页，用它告诉里面的清单「你现在藏着」 */
export const PageShown = createContext(true);

/**
 * 长清单分批画：先画一屏多一点，其余的等换页动画放完，再每帧补一批。
 * 本地歌曲的封面是整段图片数据，几百行一起画会让页面停住两三百毫秒。
 * 所在分页藏起来时停下，不和正在看的页面抢时间。
 */
export function useGradualCount(total: number): number {
  const isShown = useContext(PageShown);
  const [count, setCount] = useState(ROWS_PER_BATCH);
  useEffect(() => {
    if (!isShown || count >= total) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isStale = false;
    void whenScreenSettled().then(() => {
      if (!isStale) timer = setTimeout(() => setCount((value) => value + ROWS_PER_BATCH), 16);
    });
    return () => {
      isStale = true;
      clearTimeout(timer);
    };
  }, [count, total, isShown]);
  return Math.min(count, total);
}
