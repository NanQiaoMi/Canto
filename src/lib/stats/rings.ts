import type { ListeningStats } from "@/store/statsAchievementsStore";

/** 年轮：一圈是一天，越往外越近，线越密那天听得越多。画面和存成的图片共用这一份算法 */

export type RingDay = ListeningStats["dailyPlayData"][number];

/** 坐标按 400×400 算，中间留着写日期 */
export const RINGS_SIZE = 400;
const INNER = 62;
const OUTER = 196;
/** 相邻两根线的距离：听得最多的一天，和只听了一点的一天 */
const TIGHT = 2.6;
const LOOSE = 15;

export interface Ring {
  day: RingDay;
  radius: number;
  /** 这一圈的宽度 */
  width: number;
  /** 这一圈有多少根线；没听歌是 0 */
  lines: number;
}

export function buildRings(days: RingDay[]): Ring[] {
  const step = (OUTER - INNER) / Math.max(1, days.length);
  const most = Math.max(...days.map((day) => day.listenTime), 1);
  return days.map((day, index) => {
    const radius = INNER + step * (index + 0.5);
    const share = Math.sqrt(Math.max(0, day.listenTime) / most);
    const gap = LOOSE - (LOOSE - TIGHT) * share;
    return {
      day,
      radius,
      width: step * 0.82,
      lines: day.playCount > 0 ? Math.round((radius * Math.PI * 2) / gap) : 0,
    };
  });
}

/** 点在离圆心多远的地方 → 第几圈；点在外面或中间算最近的一圈 */
export function ringAt(distance: number, count: number): number {
  const index = Math.floor(((distance - INNER) / (OUTER - INNER)) * count);
  return Math.min(count - 1, Math.max(0, index));
}

const PAPER = "#F5F1E8";
const INK = "#191715";
const SOFT = "#5C564E";

export interface RingsPicture {
  days: RingDay[];
  /** 当前封面的颜色 */
  color: string;
  /** 哪天到哪天 */
  range: string;
  summary: string;
  font: string;
}

/** 存成图片：1600×2000 的一张纸 */
export function drawRingsPicture(
  canvas: HTMLCanvasElement,
  { days, color, range, summary, font }: RingsPicture
): void {
  canvas.width = 1600;
  canvas.height = 2000;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas unavailable");
  context.fillStyle = PAPER;
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.save();
  context.translate(800, 800);
  context.scale(1360 / RINGS_SIZE, 1360 / RINGS_SIZE);
  const circle = (radius: number) => {
    context.beginPath();
    context.arc(0, 0, radius, -Math.PI / 2, Math.PI * 1.5);
  };
  for (const { radius, width, lines } of buildRings(days)) {
    circle(radius);
    context.strokeStyle = INK;
    if (lines === 0) {
      context.globalAlpha = 0.25;
      context.lineWidth = 0.5;
      context.setLineDash([]);
    } else {
      const gap = (radius * Math.PI * 2) / lines;
      context.globalAlpha = 1;
      context.lineWidth = width;
      context.setLineDash([1.1, gap - 1.1]);
    }
    context.stroke();
  }
  context.globalAlpha = 1;
  circle(INNER - 8);
  context.fillStyle = color;
  context.fill();
  circle(3);
  context.fillStyle = INK;
  context.fill();
  context.restore();

  context.textBaseline = "alphabetic";
  context.fillStyle = INK;
  context.font = `900 170px ${font}`;
  context.fillText("年轮", 112, 1740);
  context.font = `700 46px ${font}`;
  context.fillText(range, 120, 1830);
  context.fillStyle = SOFT;
  context.font = `400 40px ${font}`;
  context.fillText(summary, 120, 1895);
  context.fillStyle = INK;
  context.font = `700 40px ${font}`;
  context.textAlign = "right";
  context.fillText("CANTO", 1480, 1895);
}
