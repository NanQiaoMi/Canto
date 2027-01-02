import { describe, expect, it } from "vitest";
import { fitTitle } from "./fitTitle";

/** 假的标题：每个字宽等于字号，按宽度折行；word 是最长的不可拆单词的字数 */
function fakeTitle(width: number, letters: number, word: number) {
  let probes = 0;
  const style = { fontSize: "", overflowWrap: "", webkitLineClamp: "", overflow: "" };
  const size = () => parseFloat(style.fontSize);
  const el = {
    style,
    clientWidth: width,
    get scrollWidth() {
      return Math.max(width, word * size());
    },
    get offsetHeight() {
      probes += 1;
      const perLine = Math.max(1, Math.floor(width / size()));
      return Math.ceil(letters / perLine) * size() * 1.02;
    },
  };
  return { el: el as unknown as HTMLElement, style, probes: () => probes };
}

/** 一档一档往下试的笨办法，当作标准答案 */
function slowFit(el: HTMLElement, max: number, room: number) {
  for (let size = Math.max(26, Math.floor(max)); size > 26; size -= 2) {
    el.style.fontSize = `${size}px`;
    const height = Math.min(room, size * 1.02 * (size > 88 ? 1 : 3) + 4);
    if (el.scrollWidth <= el.clientWidth && el.offsetHeight <= height) return size;
  }
  return 26;
}

describe("fitTitle", () => {
  it("和逐档往下试的结果一样，但只量几次", () => {
    for (const letters of [1, 4, 7, 12, 30, 80]) {
      for (const width of [280, 640, 900]) {
        for (const max of [51.2, 147, 168]) {
          const { el, style, probes } = fakeTitle(width, letters, Math.min(letters, 6));
          const size = fitTitle(el, { max, room: 300 });
          expect(probes()).toBeLessThanOrEqual(12);
          expect(parseFloat(style.fontSize)).toBe(size);
          expect(size).toBe(slowFit(fakeTitle(width, letters, Math.min(letters, 6)).el, max, 300));
        }
      }
    }
  });

  it("缩到最小还放不下才允许拆单词", () => {
    const { el, style } = fakeTitle(200, 40, 40);
    expect(fitTitle(el, { max: 168, room: 300 })).toBe(26);
    expect(style.overflowWrap).toBe("anywhere");
  });

  it("太长就截到放得下的行数，换成短歌名后恢复", () => {
    const { el, style } = fakeTitle(350, 130, 8);
    fitTitle(el, { max: 62, room: 110 });
    expect(style).toMatchObject({ fontSize: "26px", webkitLineClamp: "3", overflow: "hidden" });
    fitTitle(el, { max: 62, room: 70 });
    expect(style.webkitLineClamp).toBe("2");

    const short = fakeTitle(350, 4, 4);
    Object.assign(short.style, style);
    fitTitle(short.el, { max: 62, room: 110 });
    expect(short.style).toMatchObject({ webkitLineClamp: "", overflow: "" });
  });

  it("字变小后滚动条消失、地方变宽，也不会误当成放不下", () => {
    const style = { fontSize: "", overflowWrap: "" };
    const size = () => parseFloat(style.fontSize) || 200;
    const el = {
      style,
      // 字大时右边有 10 像素的滚动条
      get clientWidth() {
        return size() > 130 ? 544 : 554;
      },
      get scrollWidth() {
        return Math.max(this.clientWidth, 4 * size());
      },
      get offsetHeight() {
        return size() * 1.02;
      },
    };
    expect(fitTitle(el as unknown as HTMLElement, { max: 230, room: 240 })).toBe(136);
  });

  it("可以改一行最小多大", () => {
    const fit = (oneLineMin?: number) =>
      fitTitle(fakeTitle(344, 5, 1).el, { max: 230, room: 240, oneLineMin });
    expect(fit()).toBe(88);
    expect(fit(56)).toBe(68);
  });
});
