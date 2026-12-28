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

/** 歌名就是主视觉：从最大字号往下试，直到宽高都放得进去。返回最终字号。 */
export function fitTitle(el: HTMLElement, { max, room }: TitleBox): number {
  const width = el.clientWidth;
  // 量的时候不许拆单词：长单词靠缩小字号放下，缩到最小还不行才拆
  el.style.overflowWrap = "normal";
  let size = Math.max(MIN_SIZE, Math.floor(max));
  for (; size > MIN_SIZE; size -= 2) {
    el.style.fontSize = `${size}px`;
    const lines = size > ONE_LINE_MIN ? 1 : 3;
    const height = Math.min(room, size * LINE_HEIGHT * lines + 4);
    if (el.scrollWidth <= width && el.offsetHeight <= height) return size;
  }
  el.style.fontSize = `${size}px`;
  el.style.overflowWrap = "anywhere";
  return size;
}
