import type { PanelName } from "@/store/panelStore";

export const TOOL_MARK_WIDTH = 160;
export const TOOL_MARK_HEIGHT = 84;

const MIDDLE = TOOL_MARK_HEIGHT / 2;
const line = (points: [number, number][]) =>
  `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`;
const span = (from: number, to: number, step: number) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

/** 从方到圆之间的一个：power 越大越方，2 是正圆 */
function between(x: number, power: number): string {
  const size = 18;
  const bend = (value: number) => Math.sign(value) * Math.abs(value) ** (2 / power) * size;
  const points = span(0, 72, 1).map((i): [number, number] => {
    const angle = (i / 72) * 2 * Math.PI;
    return [x + bend(Math.cos(angle)), MIDDLE + bend(Math.sin(angle))];
  });
  return `${line(points)}Z`;
}

/** 一张唱片竖着切成四段，段和段拉开 */
function slices(): string[] {
  const [outer, width, gap] = [38, 19, 21];
  const paths: string[] = [];
  for (let slice = 0; slice < 4; slice++) {
    const [left, right] = [slice * width - outer, (slice + 1) * width - outer];
    const center = 10 + outer + slice * gap;
    for (let radius = 8; radius <= outer; radius += 6) {
      const [from, to] = [Math.max(left, -radius), Math.min(right, radius)];
      if (from >= to) continue;
      const rise = (x: number) => Math.sqrt(Math.max(0, radius * radius - x * x));
      for (const side of [-1, 1]) {
        const [a, b] = [MIDDLE + side * rise(from), MIDDLE + side * rise(to)];
        paths.push(
          `M${(center + from).toFixed(1)} ${a.toFixed(1)}A${radius} ${radius} 0 0 ${side < 0 ? 1 : 0} ${(center + to).toFixed(1)} ${b.toFixed(1)}`
        );
      }
    }
  }
  return paths;
}

/** 很密的线慢慢变疏，高低起伏还在 */
function thinning(): string[] {
  const paths: string[] = [];
  for (let x = 3, step = 2.4; x < 158; x += step, step *= 1.07) {
    const half = 12 + 26 * Math.abs(Math.sin(x / 24));
    paths.push(`M${x.toFixed(1)} ${(MIDDLE - half).toFixed(1)}v${(half * 2).toFixed(1)}`);
  }
  return paths;
}

/** 一条越来越轻往下走，另一条越来越响接上来 */
function handover(): string[] {
  return [1, -1].map((way) =>
    line(
      span(2, 158, 1).map((x) => {
        const share = way > 0 ? 1 - x / 160 : x / 160;
        const ease = share * share * (3 - 2 * share);
        return [x, 66 - ease * 42 + Math.sin(x / 2.2) * (1 + ease * 15)];
      })
    )
  );
}

/** 每样工具对声音做的事，画成刻线 */
export const TOOL_MARKS: Partial<Record<PanelName, string[]>> = {
  formatConverter: [40, 7, 3.2, 2].map((power, i) => between(20 + i * 40, power)),
  trackCutter: slices(),
  dsdConverter: thinning(),
  crossfadeMixer: handover(),
};
