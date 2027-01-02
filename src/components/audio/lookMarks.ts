import type { SoundLook } from "@/lib/audio/soundLooks";

export const MARK_WIDTH = 160;
export const MARK_HEIGHT = 84;

const MIDDLE = MARK_HEIGHT / 2;
const mix = (from: number, to: number, depth: number) => from + (to - from) * depth;
const at = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
const through = (points: [number, number][]) => `M${points.map(([x, y]) => at(x, y)).join("L")}`;
const wave = (from: number, to: number, y: (x: number) => number) => {
  const points: [number, number][] = [];
  for (let x = from; x <= to; x += 1) points.push([x, y(x)]);
  return through(points);
};
const upright = (x: number, half: number) =>
  `M${at(x, MIDDLE - half)}V${(MIDDLE + half).toFixed(1)}`;

/** 一声之后留下的回声：一根根变短 */
function echoes(depth: number, lasts: number): string[] {
  const lines = [upright(6, 38)];
  for (let i = 1; i < 22; i++) {
    lines.push(upright(6 + i * 7, Math.max(0.6, mix(6, 30, depth) * Math.exp(-i / lasts))));
  }
  return lines;
}

/** 每种音效对声音做了什么，画成刻线；深浅一动，线跟着动 */
const MARKS: Record<SoundLook, (depth: number) => string[]> = {
  room: (depth) => echoes(depth, 2.4),
  live: (depth) => echoes(depth, 9),
  // 墙这边什么都有，过了墙只剩慢慢的起伏
  nextDoor: (depth) => [
    wave(2, 72, (x) => MIDDLE + Math.sin(x / 11) * 16 + Math.sin(x * 1.3) * 13),
    `M78 2V${MARK_HEIGHT - 2}M84 2V${MARK_HEIGHT - 2}`,
    wave(
      90,
      158,
      (x) => MIDDLE + Math.sin(x / 11) * mix(15, 11, depth) + Math.sin(x * 1.3) * mix(6, 0, depth)
    ),
  ],
  // 上下两头被切平
  radio: (depth) => {
    const edge = mix(28, 11, depth);
    return [
      wave(2, 158, (x) => {
        const y = Math.sin(x / 3.4) * 34 * (0.75 + 0.25 * Math.sin(x / 17));
        return MIDDLE + Math.max(-edge, Math.min(edge, y));
      }),
      `M2 ${at(0, MIDDLE - edge - 6).split(" ")[1]}H158`,
      `M2 ${at(0, MIDDLE + edge + 6).split(" ")[1]}H158`,
    ];
  },
  wide: (depth) =>
    [-4, -3, -2, -1, 0, 1, 2, 3, 4].map(
      (i) => `M${at(80 + i * 1.5, MARK_HEIGHT - 2)}L${at(80 + i * mix(7, 19, depth), 2)}`
    ),
  tape: (depth) =>
    [0, 1, 2, 3, 4, 5].map((i) =>
      wave(
        2,
        158,
        (x) =>
          10 + i * 13 + Math.sin(x / 15 + i * 0.35) * mix(1, 6, depth) + Math.sin(x / 2.6) * depth
      )
    ),
};

export const drawLook = (look: SoundLook, depth: number): string[] => MARKS[look](depth);
