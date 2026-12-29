import type { Song } from "@/types/song";

/** 一面能录多少分钟 */
export const SIDE_MINUTES = [30, 45, 60] as const;

export interface TapeSong {
  song: Song;
  /** 在歌单里排第几，从 0 数 */
  index: number;
}

export interface TapeSide {
  /** A、B，长歌单接着 C、D …… */
  name: string;
  songs: TapeSong[];
  /** 知道长度的歌一共多少秒 */
  seconds: number;
  /** 不知道多长的歌有几首，没算进时间 */
  unknown: number;
  /** 还空多少秒；负数是一首歌比整面还长 */
  left: number;
}

/** 不知道长度就是 0 */
export const songSeconds = ({ duration }: Song): number =>
  Number.isFinite(duration) && duration > 0 ? duration : 0;

/** 0 是 A，25 是 Z，26 是 AA */
function sideName(at: number): string {
  const letter = String.fromCharCode(65 + (at % 26));
  return at < 26 ? letter : sideName(Math.floor(at / 26) - 1) + letter;
}

/** 按歌单的顺序一面一面往下录：放不下就翻面，从不替人换顺序 */
export function splitSides(songs: Song[], sideMinutes: number): TapeSide[] {
  const room = sideMinutes * 60;
  const sides: TapeSide[] = [];
  songs.forEach((song, index) => {
    const seconds = songSeconds(song);
    let side = sides.at(-1);
    // 比整面还长的歌自己占一面，后面的歌也不接在它后头
    if (!side || side.left < 0 || seconds > side.left) {
      side = { name: sideName(sides.length), songs: [], seconds: 0, unknown: 0, left: room };
      sides.push(side);
    }
    side.songs.push({ song, index });
    side.seconds += seconds;
    side.left = room - side.seconds;
    if (seconds === 0) side.unknown += 1;
  });
  return sides;
}

/** 把一首挪到新位置，其他的顺序不变；位置不对就原样返回 */
export function moveSong(songs: Song[], from: number, to: number): Song[] {
  const isInside = (index: number) => Number.isInteger(index) && index >= 0 && index < songs.length;
  if (from === to || !isInside(from) || !isInside(to)) return songs;
  const next = [...songs];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** 挪过去以后，这首在哪一面第几首 */
export function placeAfter(songs: Song[], from: number, to: number, sideMinutes: number) {
  const sides = splitSides(moveSong(songs, from, to), sideMinutes);
  const side = sides.find((item) => item.songs.some(({ index }) => index === to))!;
  return { side, text: `${side.name} 面第 ${to - side.songs[0].index + 1} 首` };
}

/** 「41 分 20 秒」。卡带要算到秒，lib/stats/report 的 timeText 只到分钟 */
export function tapeTime(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const parts = [
    [Math.floor(total / 3600), "小时"],
    [Math.floor((total % 3600) / 60), "分"],
    [total % 60, "秒"],
  ] as const;
  const said = parts.filter(([value]) => value > 0).map(([value, unit]) => `${value} ${unit}`);
  return said.join(" ") || "0 秒";
}

/** 一面的时间说成一句话。先取整再相减，用掉的和空着的加起来正好是一面 */
export function sideText({ seconds, left }: TapeSide): string {
  const used = Math.round(seconds);
  const rest = Math.round(seconds + left) - used;
  if (left < 0) return `用了 ${tapeTime(used)}，比一面长出 ${tapeTime(-rest)}`;
  return rest === 0
    ? `用了 ${tapeTime(used)}，正好录满`
    : `用了 ${tapeTime(used)}，还空 ${tapeTime(rest)}`;
}

/** 一共几面几盘。两面以内就是一盘 */
export function tapesText(count: number): string {
  if (count <= 2) return count === 2 ? "两面，正好一盘" : "一面就够";
  const tapes = Math.ceil(count / 2);
  return `要翻 ${count} 面，一共 ${tapes} 盘${count % 2 ? "，最后一盘只录一面" : ""}`;
}
