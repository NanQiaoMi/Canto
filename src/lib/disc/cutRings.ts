/** 整轨唱片：一首一圈，从外往里排，圈的宽窄就是这首有多长。画在 100×100 里 */

export const CUT_LABEL_RADIUS = 15;
const EDGE = 49;
/** 再短的歌也留得出一条能指到的线 */
const MIN_WIDTH = 0.9;

interface Piece {
  trackNumber: number;
  startTime: number;
  /** 0 表示一直到结尾 */
  duration: number;
}

export interface CutRing {
  trackNumber: number;
  /** 圈的中线和粗细，直接给 stroke 用 */
  radius: number;
  width: number;
}

/** 每首有多长；最后一首要靠整轨的长度算，不知道就是 null */
export function pieceSeconds(piece: Piece, total: number | null): number | null {
  if (piece.duration > 0) return piece.duration;
  return total !== null && total > piece.startTime ? total - piece.startTime : null;
}

export function cutRings(pieces: readonly Piece[], total: number | null): CutRing[] {
  const lengths = pieces.map((piece) => pieceSeconds(piece, total));
  const known = lengths.filter((seconds) => seconds !== null);
  const average = known.reduce((sum, seconds) => sum + seconds, 0) / known.length || 1;
  const sum = lengths.reduce<number>((all, seconds) => all + (seconds ?? average), 0);
  const span = EDGE - CUT_LABEL_RADIUS;
  const widths = lengths.map((seconds) => Math.max(MIN_WIDTH, ((seconds ?? average) / sum) * span));
  const scale = span / widths.reduce((all, width) => all + width, 0);
  let outer = EDGE;
  return pieces.map(({ trackNumber }, index) => {
    const width = widths[index] * scale;
    outer -= width;
    return { trackNumber, radius: outer + width / 2, width };
  });
}

/** 分割表写到了音频外面，多半不是同一张 */
export const isWrongSheet = (pieces: readonly Piece[], total: number | null): boolean =>
  total !== null && pieces.some(({ startTime }) => startTime >= total);
