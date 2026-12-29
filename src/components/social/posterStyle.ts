import type { PosterConfig } from "@/utils/posterWorkshop";

/** 颗粒 */
export const NOISE = `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`;

export const lyricFontOf = (font: PosterConfig["lyricFont"]): string => {
  switch (font) {
    case "serif":
      return "Georgia, 'Times New Roman', serif";
    case "mono":
      return "'Courier New', Courier, monospace";
    case "cursive":
      return "'Comic Sans MS', cursive, sans-serif";
    default:
      return "system-ui, -apple-system, sans-serif";
  }
};

export const lyricShadowOf = (effect: PosterConfig["textEffect"], color: string): string => {
  switch (effect) {
    case "shadow":
      return "0 4px 12px rgba(0,0,0,0.5)";
    case "glow":
      return `0 0 15px ${color}, 0 0 30px ${color}`;
    case "neon":
      return `0 0 5px #fff, 0 0 10px #fff, 0 0 20px ${color}, 0 0 40px ${color}`;
    case "stroke":
      return "-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000";
    default:
      return "none";
  }
};

const LATIN_WIDTH = 0.6;

/** 估一行字有多宽（以字号为 1）：汉字占一格，西文大约 0.6 */
const widthOf = (line: string) =>
  Array.from(line).reduce((sum, char) => sum + (/[\u2e80-\uffff]/.test(char) ? 1 : LATIN_WIDTH), 0);

/** 想用 wish 这么大的字；放不下就缩到放得下为止 */
export function fitText(
  text: string,
  { width, height, lineHeight, wish }: Record<"width" | "height" | "lineHeight" | "wish", number>
): number {
  const lines = text.split("\n").map(widthOf);
  for (let size = Math.round(wish); size > 16; size--) {
    const rows = lines.reduce(
      (sum, line) => sum + Math.max(1, Math.ceil((line * size * 1.04) / width)),
      0
    );
    if (rows * size * lineHeight <= height) return size;
  }
  return 16;
}
