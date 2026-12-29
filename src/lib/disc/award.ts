/** 成就的刻纹：哪一类刻哪一种花样，越难的刻得越密。100×100 的坐标，花样在片心和边缘之间 */

export interface AwardLook {
  conditionType?: string;
  difficulty: string;
  total: number;
}

const INNER = 26;
const OUTER = 44;
const LEVELS = ["bronze", "silver", "gold", "platinum", "legendary"];
const TAU = Math.PI * 2;

const at = (angle: number, r: number) =>
  `${(50 + r * Math.sin(angle)).toFixed(2)} ${(50 - r * Math.cos(angle)).toFixed(2)}`;
const each = <T>(count: number, make: (index: number) => T) =>
  Array.from({ length: count }, (_, index) => make(index));

/** 绕着圆心的一条线，半径随角度变 */
const loop = (radius: (angle: number) => number, laps = 1) => {
  const steps = 144 * laps;
  return `M${each(steps + 1, (i) => at((i / steps) * laps * TAU, radius((i / steps) * laps * TAU))).join("L")}`;
};
const rings = (count: number) =>
  each(count, (i) => {
    const r = OUTER - ((OUTER - INNER) * i) / Math.max(1, count - 1);
    return loop(() => r);
  }).join("");
const rays = (count: number, from: (index: number) => number) =>
  each(count, (i) => `M${at((i / count) * TAU, from(i))}L${at((i / count) * TAU, OUTER)}`).join("");

/** 和换歌的斜扫同一个角度的斜线，只留在花样那一圈里 */
function slants(count: number): string {
  const turn = (-42 * Math.PI) / 180;
  const [dx, dy] = [Math.cos(turn), Math.sin(turn)];
  const point = (along: number, off: number) =>
    `${(50 + along * dx - off * dy).toFixed(2)} ${(50 + along * dy + off * dx).toFixed(2)}`;
  return each(count, (i) => {
    const off = -OUTER + (OUTER * 2 * (i + 0.5)) / count;
    const far = Math.sqrt(OUTER ** 2 - off ** 2);
    const near = Math.abs(off) < INNER ? Math.sqrt(INNER ** 2 - off ** 2) : 0;
    return `M${point(-far, off)}L${point(-near, off)}M${point(near, off)}L${point(far, off)}`;
  }).join("");
}

export function awardPath({ conditionType, difficulty }: AwardLook): string {
  const level = Math.max(0, LEVELS.indexOf(difficulty));
  const middle = (INNER + OUTER) / 2;
  const reach = (OUTER - INNER) / 2;
  switch (conditionType) {
    // 放了多少次：一根线绕了多少圈
    case "plays":
    case "completion": {
      const laps = 3 + level;
      return loop((angle) => OUTER - ((OUTER - INNER) * angle) / (laps * TAU), laps);
    }
    // 多少首歌：一圈圈声波
    case "songs":
      return each(2 + level, (i) => {
        const r = OUTER - 2.5 - ((OUTER - INNER - 5) * i) / (1 + level);
        return loop((angle) => r + 2.2 * Math.sin(angle * 16));
      }).join("");
    // 多少位歌手：从片心发散出去
    case "artists":
      return rays(16 + level * 12, () => INNER);
    // 多少张专辑：叠着的唱片
    case "albums":
      return rings(3 + level);
    // 多少小时：表盘
    case "time":
      return rays(24 + level * 12, (i) => (i % 6 === 0 ? INNER : OUTER - 7)) + rings(2);
    // 连着多少天：一瓣接一瓣
    case "streak":
      return each(2 + level, (i) =>
        loop((angle) => middle + reach * Math.sin(angle * 5 + (i * Math.PI) / (1 + level)))
      ).join("");
    // 高音质：很密的波
    case "quality":
      return loop((angle) => middle + reach * Math.sin(angle * 48));
    case "pro-tools":
      return slants(10 + level * 2);
    // 某个时段、某种听法：错开的两半
    default:
      return each(3 + level, (i) => {
        const r = OUTER - ((OUTER - INNER) * i) / (2 + level);
        const low = Math.max(INNER, r - 3);
        return `M${at(0, r)}A${r} ${r} 0 0 1 ${at(Math.PI, r)}M${at(Math.PI, low)}A${low} ${low} 0 0 1 ${at(0, low)}`;
      }).join("");
  }
}

/** 片心上的数：1000 → 1千，20000 → 2万，时长按小时；没有数量可言的不写 */
export function awardNumber({ conditionType, total }: AwardLook): string {
  if (!conditionType || conditionType === "special") return "";
  const count = conditionType === "time" ? total / 3600 : total;
  if (count >= 10000) return `${count / 10000}万`;
  if (count >= 1000) return `${count / 1000}千`;
  return String(count);
}
