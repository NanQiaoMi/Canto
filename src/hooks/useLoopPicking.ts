import { useEffect, useState } from "react";
import { isAnyPanelOpen } from "@/store/actions/shellActions";
import { startLoop } from "@/store/actions/loopActions";

export interface LoopPicking {
  isOn: boolean;
  /** 已经定下的那一头（秒） */
  from: number | null;
  begin: () => void;
  cancel: () => void;
  mark: (time: number) => void;
  finish: (from: number, to: number) => void;
}

/** 正在选要循环的一段。记着是哪首歌的：换了歌，选到一半的自然作废。 */
export function useLoopPicking(songId: string | undefined): LoopPicking {
  const [pick, setPick] = useState<{ songId: string; from: number | null } | null>(null);
  const mine = pick && pick.songId === songId ? pick : null;
  const isOn = mine !== null;

  // Esc 先停下选段，不回首页
  useEffect(() => {
    if (!isOn) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || isAnyPanelOpen()) return;
      setPick(null);
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isOn]);

  return {
    isOn,
    from: mine?.from ?? null,
    begin: () => songId && setPick({ songId, from: null }),
    cancel: () => setPick(null),
    mark: (from) => songId && setPick({ songId, from }),
    finish: (from, to) => {
      if (songId) startLoop(songId, from, to);
      setPick(null);
    },
  };
}
