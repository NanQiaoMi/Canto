/** 歌手海报：挑出一位歌手的歌，按放过的次数把封面拼成一块。只算数，不碰界面。 */
import { isKnownName } from "@/lib/stats/listeningHistory";
import type { Song } from "@/types/song";

/** 有这位歌手的歌，合唱的也算；大小写不同算同一位 */
export function songsOfArtist(
  name: string,
  songs: Song[],
  singersOf: (artist: string) => string[]
): Song[] {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return [];
  const known = new Map<string, boolean>();
  const has = (artist: string) => {
    let answer = known.get(artist);
    if (answer === undefined) {
      answer =
        artist.trim().toLowerCase() === wanted ||
        singersOf(artist).some((singer) => singer.toLowerCase() === wanted);
      known.set(artist, answer);
    }
    return answer;
  };
  return songs.filter(({ artist }) => has(artist ?? ""));
}

/** 放得多的在前，一样多的按歌名 */
export function sortByPlays(songs: Song[], playsOf: (id: string) => number): Song[] {
  const order = new Intl.Collator("zh-CN", { numeric: true });
  return songs
    .map((song) => ({ song, plays: playsOf(song.id) }))
    .sort((a, b) => b.plays - a.plays || order.compare(a.song.title, b.song.title))
    .map(({ song }) => song);
}

export interface PosterCover {
  /** 点这张封面放的歌：这张专辑里排最前的那首 */
  song: Song;
  cover: string;
  /** 整张专辑一共放过几次 */
  weight: number;
}

/** 同一张专辑或同一张封面只算一张。songs 要先按 sortByPlays 排好 */
export function coversOf(
  songs: Song[],
  playsOf: (id: string) => number,
  isRealCover: (cover: string | undefined) => boolean
): PosterCover[] {
  const covers: PosterCover[] = [];
  const known = new Map<string, PosterCover>();
  const keysOf = ({ album, cover }: Song) => [
    ...(isKnownName(album?.trim()) ? [`album:${album.trim().toLowerCase()}`] : []),
    ...(isRealCover(cover) ? [`cover:${cover}`] : []),
  ];
  for (const song of songs) {
    if (!isRealCover(song.cover)) continue;
    const keys = keysOf(song);
    let found = keys.map((key) => known.get(key)).find(Boolean);
    if (!found) {
      found = { song, cover: song.cover!, weight: 0 };
      covers.push(found);
    }
    for (const key of keys) if (!known.has(key)) known.set(key, found);
  }
  for (const song of songs) {
    const found = keysOf(song)
      .map((key) => known.get(key))
      .find(Boolean);
    if (found) found.weight += playsOf(song.id);
  }
  return covers.sort((a, b) => b.weight - a.weight);
}

export interface PosterTile {
  id: string;
  /** 左上角在第几列、第几行，0 起 */
  x: number;
  y: number;
  /** 边长占几格 */
  size: number;
}

export interface Poster {
  tiles: PosterTile[];
  rows: number;
  /** 排不下的有几张 */
  left: number;
}

const MAX_COVERS = 40;
const SIZES = [1, 2, 3, 4, 6, 8, 9, 12];
/** 高和宽差不多到这个比例最好看，动作也还留在第一屏 */
const HEIGHT = 0.62;
/** 最大的一档最多几张，再多就不显得大了 */
const MOST_BIG = 6;

interface Tier {
  size: number;
  count: number;
}

/** 从最低最靠左的缺口填起，放得下的里面挑最大的。中间会漏洞的返回 null */
function place(ids: string[], tiers: Tier[], columns: number): PosterTile[] | null {
  const heights = new Array<number>(columns).fill(0);
  const queues: { size: number; ids: string[] }[] = [];
  let from = 0;
  for (const { size, count } of tiers) {
    queues.push({ size, ids: ids.slice(from, from + count) });
    from += count;
  }
  const tiles: PosterTile[] = [];
  while (tiles.length < from) {
    const y = Math.min(...heights);
    const x = heights.indexOf(y);
    let end = x;
    while (end < columns && heights[end] === y) end += 1;
    const next = queues.find(({ size, ids: rest }) => rest.length > 0 && size <= end - x);
    if (!next) return null;
    tiles.push({ id: next.ids.shift()!, x, y, size: next.size });
    heights.fill(y + next.size, x, x + next.size);
  }
  // 空的只许留在右下角
  return heights.every((height, x) => x === 0 || height <= heights[x - 1]) ? tiles : null;
}

/**
 * 把封面拼成一块方格：放得越多越大，一样多的一样大，中间不留空。
 * 先列出所有「几张大、几张中、几张小」的分法，按离理想大小多远排好，
 * 拼出来空得最少的那个就是。
 */
export function posterLayout(covers: { id: string; weight: number }[], columns: number): Poster {
  const room = Math.min(MAX_COVERS, Math.max(1, Math.floor(columns * columns * 0.7)));
  const all = [...new Map([...covers].reverse().map((cover) => [cover.id, cover])).values()]
    .reverse()
    .sort((a, b) => b.weight - a.weight);
  const shown = all.slice(0, room);
  const total = shown.length;
  if (total === 0) return { tiles: [], rows: 0, left: 0 };

  // 加一：没放过的也要看得见，一次和两次也不至于差一倍
  const areas = shown.map(({ weight }) => Math.max(0, weight) + 1);
  const unit = (columns * columns * HEIGHT) / areas.reduce((sum, area) => sum + area, 0);
  const sums = [0];
  const squares = [0];
  areas.forEach((area, index) => {
    const ideal = Math.min(columns, Math.max(1, Math.sqrt(area * unit)));
    sums.push(sums[index] + ideal);
    squares.push(squares[index] + ideal * ideal);
  });
  /** 从第 a 张到第 b 张都排成 size，一共差多少 */
  const missBy = (size: number, a: number, b: number) =>
    size * size * (b - a) - 2 * size * (sums[b] - sums[a]) + squares[b] - squares[a];

  const cuts = [total];
  for (let at = total - 1; at > 0; at -= 1) {
    if (shown[at].weight !== shown[at - 1].weight) cuts.push(at);
  }
  const sizes = SIZES.filter((size) => size <= columns);
  const emptyCost = 4 / (columns * columns);
  const plans: { tiers: Tier[]; score: number; spare: number }[] = [];
  const consider = (tiers: Tier[]) => {
    const [first] = tiers;
    if (first.size > 1 && tiers.length > 1 && first.count > MOST_BIG) return;
    const area = tiers.reduce((sum, { size, count }) => sum + size * size * count, 0);
    const isPlain = tiers.length === 1 && first.size === 1;
    if (area > columns * columns && !isPlain) return;
    let from = 0;
    let miss = 0;
    for (const { size, count } of tiers) {
      miss += missBy(size, from, from + count);
      from += count;
    }
    const spare = Math.max(first.size, Math.ceil(area / columns)) * columns - area;
    const tall = area / (columns * columns * HEIGHT) - 1;
    plans.push({
      tiers,
      spare,
      score: miss / squares[total] + spare * emptyCost + tall * tall,
    });
  };
  for (const big of sizes) {
    for (const a of cuts) {
      if (a === total) consider([{ size: big, count: a }]);
      else {
        for (const middle of sizes) {
          if (middle >= big) break;
          for (const b of cuts) {
            if (b <= a) break;
            const two = [
              { size: big, count: a },
              { size: middle, count: b - a },
            ];
            if (b === total) consider(two);
            else {
              for (const small of sizes) {
                if (small >= middle) break;
                consider([...two, { size: small, count: total - b }]);
              }
            }
          }
        }
      }
    }
  }
  plans.sort((a, b) => a.score - b.score);
  const ids = shown.map(({ id }) => id);
  // 全是一格的分法一定拼得成，所以总有结果
  let best: Poster = { tiles: [], rows: 0, left: all.length };
  let bestScore = Infinity;
  for (const { tiers, score, spare } of plans) {
    if (score >= bestScore) break;
    const tiles = place(ids, tiers, columns);
    if (!tiles) continue;
    const rows = Math.max(...tiles.map(({ y, size }) => y + size));
    const filled = tiles.reduce((sum, { size }) => sum + size * size, 0);
    // 预估时不知道会空多少，拼完按实际的算
    const real = score + (rows * columns - filled - spare) * emptyCost;
    if (real >= bestScore) continue;
    best = { tiles, rows, left: all.length - total };
    bestScore = real;
  }
  return best;
}
