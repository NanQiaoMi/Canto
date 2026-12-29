import { cutSpineArt, readCover } from "./discEngraver";

export interface SpineArtSize {
  /** 画有多大（CSS 像素） */
  width: number;
  height: number;
}
/** 两张图的地址：深线印浅色书脊，浅线印深色书脊 */
export interface SpineArt {
  dark: string;
  light: string;
}

/** 沟槽的间距（CSS 像素） */
const GAP = 3.6;
/** 再宽也只刻到这么细 */
const MAX_WIDTH = 2600;
/** 够几屏的架子用；更早的丢掉 */
const MAX_ARTS = 24;
const arts = new Map<string, Promise<SpineArt | null>>();

async function cut(covers: string[], { width, height }: SpineArtSize): Promise<SpineArt | null> {
  let pixels: Uint8ClampedArray | null = null;
  for (const cover of covers) {
    pixels = await readCover(cover);
    if (pixels) break;
  }
  if (!pixels) return null;
  const scale = Math.min(2, Math.max(1, window.devicePixelRatio || 1), MAX_WIDTH / width);
  const lines = await cutSpineArt({
    pixels,
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    gap: GAP * scale,
  });
  return (
    lines && { dark: URL.createObjectURL(lines.dark), light: URL.createObjectURL(lines.light) }
  );
}

/** 用第一张读得出来的封面，刻一层书脊的画。都读不出来就是 null，书脊保持纯色 */
export function engraveSpineArt(covers: string[], size: SpineArtSize): Promise<SpineArt | null> {
  const key = `${size.width}x${size.height}@${window.devicePixelRatio}|${covers.join("|")}`;
  const known = arts.get(key);
  arts.delete(key);
  const art = known ?? cut(covers, size).catch(() => null);
  arts.set(key, art);
  if (arts.size > MAX_ARTS) {
    const [oldest, old] = arts.entries().next().value!;
    arts.delete(oldest);
    void old.then((gone) => {
      if (!gone) return;
      URL.revokeObjectURL(gone.dark);
      URL.revokeObjectURL(gone.light);
    });
  }
  return art;
}
