import { useEffect, useRef, type RefObject } from "react";
import { usePlaybackControls } from "@/hooks/usePlaybackControls";
import { isPhoneSheet } from "@/hooks/useSheetSwipe";
import { followFinger } from "@/lib/touch/followFinger";

const FLING_SPEED = 0.4;
const FLING_MIN_PX = 24;
/** 新歌迟迟不来（比如没有下一首），封面自己回来 */
const COME_BACK_MS = 900;

/** 手机播放页：封面往左划是下一首，往右划是上一首，没划够就弹回 */
export function useCoverSwipe(coverRef: RefObject<HTMLElement | null>, songId?: string) {
  const { skip, isSkipDisabled } = usePlaybackControls();
  const latest = useRef({ skip, isSkipDisabled });
  useEffect(() => {
    latest.current = { skip, isSkipDisabled };
  });

  useEffect(() => {
    const cover = coverRef.current;
    if (!cover) return;
    let timer: ReturnType<typeof setTimeout>;
    const place = (transform: string, opacity = "") => {
      cover.style.transition = "transform var(--touch) ease-out, opacity var(--touch) ease-out";
      cover.style.transform = transform;
      cover.style.opacity = opacity;
    };
    const stop = followFinger(cover, {
      way: () => (isPhoneSheet() ? "sideways" : null),
      onMove: (offset) => {
        clearTimeout(timer);
        cover.style.transition = "none";
        cover.style.opacity = "";
        // 没有别的歌可换：拉得动一点，但明显拉不走
        const pull = latest.current.isSkipDisabled ? offset * 0.2 : offset;
        cover.style.transform = `translateX(${pull}px)`;
      },
      onEnd: (offset, speed) => {
        const isFlung =
          Math.abs(speed) > FLING_SPEED &&
          Math.abs(offset) > FLING_MIN_PX &&
          Math.sign(speed) === Math.sign(offset);
        const isAway = isFlung || Math.abs(offset) > cover.clientWidth / 2;
        if (!isAway || latest.current.isSkipDisabled) return place("");
        place(`translateX(${offset > 0 ? "" : "-"}120%)`, "0");
        latest.current.skip(offset < 0 ? "next" : "previous");
        timer = setTimeout(() => place(""), COME_BACK_MS);
      },
    });
    return () => {
      clearTimeout(timer);
      stop();
      cover.removeAttribute("style");
    };
    // 换歌后封面是新的元素，重新接上
  }, [coverRef, songId]);
}
