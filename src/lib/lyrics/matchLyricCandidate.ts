/**
 * 从歌词搜索结果里挑出与目标歌曲真正匹配的一条。
 *
 * 搜索接口总会返回"最像"的结果，哪怕曲库里根本没有这首歌；直接取第一条会给
 * 用户显示别人的歌词。这里要求歌名一致且歌手对得上，否则返回 undefined。
 */
export interface LyricCandidate {
  id?: number | string;
  name?: string;
  artists?: Array<{ name?: string }>;
  /** 毫秒 */
  duration?: number;
}

export interface LyricTarget {
  title: string;
  artist?: string;
  /** 秒 */
  duration?: number;
}

const UNKNOWN_ARTISTS = new Set([
  "",
  "unknown",
  "unknownartist",
  "未知",
  "未知歌手",
  "未知艺术家",
  "未知艺人",
]);
/** 歌手未知时只能靠时长佐证，容差必须很小。 */
const UNKNOWN_ARTIST_TOLERANCE_SECONDS = 3;

const compact = (value: string): string =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

/** 去掉括号内的版本说明，如 "晴天 (Live)" -> "晴天"。 */
const withoutBrackets = (value: string): string =>
  value.normalize("NFKC").replace(/\([^)]*\)|\[[^\]]*\]|【[^】]*】/g, " ");

const splitArtists = (value: string): string[] =>
  value
    .normalize("NFKC")
    .split(/[/,&;、|]|\bfeat\b\.?|\bft\b\.?/i)
    .map(compact)
    .filter(Boolean);

function isSameArtist(a: string, b: string): boolean {
  if (a === b) return true;
  // "周杰伦 Jay Chou" 与 "周杰伦"；过短的片段不做包含判断，避免误配。
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  const minLength = /\p{Script=Han}/u.test(short) ? 2 : 4;
  return short.length >= minLength && long.includes(short);
}

export function pickLyricCandidate<T extends LyricCandidate>(
  candidates: readonly T[] | null | undefined,
  target: LyricTarget
): T | undefined {
  const title = compact(target.title);
  if (!title || !Array.isArray(candidates)) return undefined;

  const baseTitle = compact(withoutBrackets(target.title));
  const artistKnown = !UNKNOWN_ARTISTS.has(compact(target.artist ?? ""));
  const targetArtists = splitArtists(target.artist ?? "");

  let best: { candidate: T; exact: boolean; gap: number } | undefined;
  for (const candidate of candidates as readonly T[]) {
    if (!candidate?.id || !candidate.name) continue;

    const exact = compact(candidate.name) === title;
    const sameBase = baseTitle !== "" && compact(withoutBrackets(candidate.name)) === baseTitle;
    if (!exact && !sameBase) continue;

    const gap =
      target.duration && candidate.duration
        ? Math.abs(candidate.duration / 1000 - target.duration)
        : Number.POSITIVE_INFINITY;

    if (artistKnown) {
      const names = (candidate.artists ?? []).flatMap((artist) => splitArtists(artist.name ?? ""));
      if (!names.some((name) => targetArtists.some((wanted) => isSameArtist(name, wanted)))) {
        continue;
      }
    } else if (!exact || gap > UNKNOWN_ARTIST_TOLERANCE_SECONDS) {
      continue;
    }

    const isBetter = !best || (exact !== best.exact ? exact : gap < best.gap);
    if (isBetter) best = { candidate, exact, gap };
  }
  return best?.candidate;
}
