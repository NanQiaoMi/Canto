import { create } from "zustand";
import { SOUND_LOOKS, type SoundLook } from "@/lib/audio/soundLooks";
import { soundStage } from "@/lib/audio/soundStage";

interface SoundLookState {
  /** 现在听的是哪一种，null 是原声 */
  look: SoundLook | null;
  /** 上次选的，「听原声」之后还能切回来 */
  last: SoundLook | null;
  /** 每种各记各的深浅，0–100 */
  depths: Record<SoundLook, number>;
  /** 点没选的换过去，点选着的关掉 */
  toggle: (look: SoundLook) => void;
  /** 在原声和上次那种之间来回切 */
  compare: () => void;
  setDepth: (depth: number) => void;
}

/** 故意不存：重新打开总是原声，免得以为歌坏了 */
export const useSoundLookStore = create<SoundLookState>()((set, get) => {
  const hear = (look: SoundLook | null) => {
    const last = look ?? get().last;
    soundStage.set(look, last ? get().depths[last] / 100 : 0.5);
    set({ look, last });
  };
  return {
    look: null,
    last: null,
    depths: Object.fromEntries(SOUND_LOOKS.map((look) => [look, 50])) as Record<SoundLook, number>,
    toggle: (look) => hear(get().look === look ? null : look),
    compare: () => hear(get().look ? null : get().last),
    setDepth: (depth) => {
      const { last, depths } = get();
      if (!last) return;
      set({ depths: { ...depths, [last]: Math.max(0, Math.min(100, depth)) } });
      // 动了深浅就是想听它：正在听原声的切回来
      hear(last);
    },
  };
});
