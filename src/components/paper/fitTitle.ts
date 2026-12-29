/** 一行放得下、且不小于这个字号时只排一行；再长就缩小并折成最多三行 */
const ONE_LINE_MIN = 88;
const MIN_SIZE = 26;
const LINE_HEIGHT = 1.02;

export interface TitleBox {
  /** 起始（最大）字号 */
  max: number;
  /** 可用高度 */
  room: number;
}

/**
 * 歌名就是主视觉：取宽高都放得进去的最大字号，返回它。
 * 每试一个字号浏览器都要重新排版，所以折半找，不一档一档往下试。
 */
export function fitTitle(el: HTMLElement, { max, room }: TitleBox): number {
  const width = el.clientWidth;
  // 量的时候不许拆单词：长单词靠缩小字号放下，缩到最小还不行才拆
  el.style.overflowWrap = "normal";
  const fits = (size: number, lines: number) => {
    el.style.fontSize = `${size}px`;
    const height = Math.min(room, size * LINE_HEIGHT * lines + 4);
    return el.scrollWidth <= width && el.offsetHeight <= height;
  };
  /** 从 top 起每档小 2px，在大于 floor 的档位里找最大的一档 */
  const largest = (top: number, floor: number, lines: number): number | null => {
    let low = 0;
    let high = Math.max(0, Math.ceil((top - floor) / 2));
    const none = high;
    // 长歌名连最小的一档都放不下，一次就知道，不必折半试到底
    if (none === 0 || !fits(top - (none - 1) * 2, lines)) return null;
    high = none - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (fits(top - middle * 2, lines)) high = middle;
      else low = middle + 1;
    }
    return top - low * 2;
  };

  const top = Math.max(MIN_SIZE, Math.floor(max));
  const small = top > ONE_LINE_MIN ? ONE_LINE_MIN - (top % 2) : top;
  const size = largest(top, ONE_LINE_MIN, 1) ?? largest(small, MIN_SIZE, 3);
  el.style.fontSize = `${size ?? MIN_SIZE}px`;
  if (size === null) el.style.overflowWrap = "anywhere";
  return size ?? MIN_SIZE;
}
