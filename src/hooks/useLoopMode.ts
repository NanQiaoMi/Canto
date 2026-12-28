import { usePlayerStore, type LoopMode } from "@/store/playerStore";

const ORDER: LoopMode[] = ["none", "all", "single", "shuffle"];
const LABELS: Record<LoopMode, string> = {
  none: "顺序播放",
  all: "列表循环",
  single: "单曲循环",
  shuffle: "随机播放",
};

/** 播放顺序：一个按钮轮流切换四种 */
export function useLoopMode() {
  const mode = usePlayerStore((state) => state.loopMode);
  const setLoopMode = usePlayerStore((state) => state.setLoopMode);
  return {
    mode,
    label: LABELS[mode],
    cycle: () => setLoopMode(ORDER[(ORDER.indexOf(mode) + 1) % ORDER.length]),
  };
}
