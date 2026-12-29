/**
 * 给歌单画封面：色带、刻线、大字三种，都是几 KB 的矢量图，直接存进歌单的 cover。
 * 只用传进来的内容算，不用随机数，所以同一张歌单永远画成同一张。
 */
export type PlaylistArtKind = "stripes" | "lines" | "type";

type Timed = Pick<ArtSong, "duration">;
export interface ArtSong {
  title: string;
  artist: string;
  /** 秒；不知道就给 0，按平均长度画 */
  duration: number;
  /** rgb(…) 或 #rrggbb */
  color: string;
  /** 真的听过才有：整首的响度，0–1 */
  loudness?: ArrayLike<number>;
}

const SIDE = 600;
const PAPER = "#f5f1e8";
const INK = "#191715";
const TERRACOTTA = "#d97757";
/** 月牙开口那道斜线：-42° */
const SLOPE = Math.tan((42 * Math.PI) / 180);
/** 再多就合并或抽着画：一是看不清，二是整张要在 10 KB 以内 */
const MAX_STRIPES = 60;
const MAX_LINES = 32;
/** 刻线一共用多少个点，按线数平分 */
const LINE_POINTS = 960;
const FONT = "Outfit,PingFang SC,Microsoft YaHei,Noto Sans SC,Arial,sans-serif";

const hexOf = (color: string): string => {
  if (/^#[\da-f]{6}$/i.test(color)) return color;
  const parts = /^rgb\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*\)$/.exec(color)?.slice(1).map(Number);
  if (!parts || parts.some((part) => part > 255)) return TERRACOTTA;
  return `#${parts.map((part) => part.toString(16).padStart(2, "0")).join("")}`;
};
const short = (value: number) => String(Math.round(value * 10) / 10);

/** 把 count 首均匀分成最多 max 组，返回每组的起止 */
function groups(count: number, max: number): [number, number][] {
  const total = Math.min(count, max);
  return Array.from({ length: total }, (_, i) => [
    Math.floor((i * count) / total),
    Math.floor(((i + 1) * count) / total),
  ]);
}

/** 不知道长度的按平均长度算；都不知道就一样长 */
function lengthsOf(songs: Timed[]): number[] {
  const isKnown = (value: number) => Number.isFinite(value) && value > 0;
  const known = songs.map(({ duration }) => duration).filter(isKnown);
  const average = known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : 1;
  return songs.map(({ duration }) => (isKnown(duration) ? duration : average));
}

/** 每条用哪一首的颜色、多长 */
function stripesOf(songs: Timed[]): { index: number; length: number }[] {
  const lengths = lengthsOf(songs);
  return groups(songs.length, MAX_STRIPES).map(([from, to]) => {
    let index = from;
    let length = 0;
    for (let i = from; i < to; i++) {
      length += lengths[i];
      if (lengths[i] > lengths[index]) index = i;
    }
    return { index, length };
  });
}

/** 真正画出来的是哪几首：读颜色、数响度时只管它们 */
export function drawnSongs(kind: "stripes" | "lines", songs: Timed[]): number[] {
  return kind === "stripes"
    ? stripesOf(songs).map(({ index }) => index)
    : groups(songs.length, MAX_LINES).map(([from, to]) => Math.floor((from + to - 1) / 2));
}

/** 一首一条，从上面垂下来，末端照 -42° 剪开 */
function drawStripes(songs: ArtSong[]): string {
  const ground = `<path fill="${INK}" d="M0 0h${SIDE}v${SIDE}H0z"/>`;
  // 一首都没有：只有还没印的几条空位
  if (songs.length === 0) {
    const slots = Array.from({ length: 8 }, (_, i) => `M${i * 75 + 3} 0h69V534l-69 62z`).join("");
    return `${ground}<path fill="${PAPER}" d="${slots}"/>`;
  }
  const stripes = stripesOf(songs);
  const total = stripes.reduce((sum, { length }) => sum + length, 0);
  let at = 0;
  const strips = stripes.map(({ index, length }, i) => {
    const width = (length / total) * SIDE;
    const gap = i === stripes.length - 1 ? 0 : Math.min(5, width * 0.12);
    const [left, own] = [Math.round(at * 10) / 10, Math.round((width - gap) * 10) / 10];
    const slope = Math.min(own * SLOPE, SIDE * 0.45);
    at += width;
    return `<path fill="${hexOf(songs[index].color)}" d="M${left} 0h${own}V${short(SIDE - slope)}L${left} ${SIDE}z"/>`;
  });
  return ground + strips.join("");
}

/** 名字 → 一串固定的小数（0–1） */
function numbersOf(name: string): () => number {
  let state = 2166136261;
  for (const char of name) state = Math.imul(state ^ char.codePointAt(0)!, 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 没听过的歌：按歌名和歌手定几处起伏 */
function patternOf({ title, artist }: ArtSong): (at: number) => number {
  const next = numbersOf(`${title}\n${artist}`.trim().toLowerCase());
  const swells = Array.from({ length: 2 + Math.floor(next() * 3) }, () => ({
    at: 0.06 + next() * 0.88,
    wide: 0.05 + next() * 0.12,
    high: 0.4 + next() * 0.6,
  }));
  const height = (at: number) =>
    swells.reduce(
      (sum, swell) => sum + swell.high * Math.exp(-(((at - swell.at) / swell.wide) ** 2)),
      0
    );
  // 叠在一起超过顶的按比例压低，不削平
  const top = Math.max(1, ...Array.from({ length: 50 }, (_, i) => height(i / 49)));
  return (at) => height(at) / top;
}

/** 真实的响度：取这一小段的平均，再拉开轻重 */
function measured(loudness: ArrayLike<number>, points: number): (at: number) => number {
  const values = Array.from({ length: points + 1 }, (_, i) => {
    const from = Math.floor((i / (points + 1)) * loudness.length);
    const to = Math.max(from + 1, Math.floor(((i + 1) / (points + 1)) * loudness.length));
    let sum = 0;
    for (let j = from; j < to; j++) sum += Math.min(1, Math.max(0, loudness[j] || 0));
    return sum / (to - from);
  });
  const top = Math.max(...values);
  const low = Math.min(...values);
  return (at) => {
    const value = values[Math.round(at * points)];
    return top - low < 0.05 ? value : ((value - low) / (top - low)) * top;
  };
}

/**
 * 顺着这些点画一条圆滑的边，横向每步 1 格。t 命令的控制点由前一个推出来，取整的误差会越滚越大，
 * 所以每一步都照实际的控制点重新算，误差停在一个单位以内。
 */
function edge(ys: number[], step: 1 | -1): string {
  let control = Math.round(ys[0]);
  let y = control;
  const moves = ys.map((_, i) => {
    const to = Math.round((control + (ys[i + 1] ?? ys[i])) / 2);
    const move = `${step},${to - y}`;
    control = 2 * to - control;
    y = to;
    return move;
  });
  return `q${step / 2},0,${moves[0]}t${moves.slice(1).join(",")}`.replace(/,-/g, "-");
}

/** 歌少的时候，每条线两边各刻几道陪线，被响的地方推开 */
const echoesOf = (count: number) =>
  count > 10 ? 0 : count > 5 ? 1 : count > 3 ? 2 : [7, 7, 4, 3][count];

/** 一首一条线，从上往下排；响的地方变粗，上下几条顺着同一道弯 */
function drawLines(songs: ArtSong[], field: string): string {
  const drawn = drawnSongs("lines", songs).map((index) => songs[index]);
  const count = Math.max(1, drawn.length);
  const echoes = echoesOf(drawn.length);
  const strands = count * (1 + echoes * 2);
  const points = Math.min(64, Math.floor(LINE_POINTS / strands));
  // 纵向用半个单位，细线才不会忽粗忽细
  const row = (SIDE * 2) / count;
  const thin = Math.max(2.5, Math.min(5, (SIDE / strands) * 0.08));
  const bend = drawn.length ? Math.min(row * 0.45, 60) : 0;

  const ribbon = (middle: number[], half: number[]) => {
    const top = middle.map((y, i) => y - half[i]);
    const bottom = middle.map((y, i) => y + half[i]).reverse();
    return `M0 ${Math.round(top[0])}${edge(top, 1)}V${Math.round(bottom[0])}${edge(bottom, -1)}z`;
  };
  const along = Array.from({ length: points }, (_, i) => i / (points - 1));
  const paths = Array.from({ length: count }, (_, i) => {
    const song = drawn[i] as ArtSong | undefined;
    const swell = !song
      ? () => 0
      : song.loudness?.length
        ? measured(song.loudness, points)
        : patternOf(song);
    // 有陪线时弯得一样，相邻两首的陪线才不会相交
    const lean = 0.6 + (echoes ? 0 : (i / count) * 2.6);
    const middle = along.map((at) => row * (i + 0.5) + bend * Math.sin(at * 5.2 + lean));
    const reach = echoes ? 0.3 : 0.33;
    const half = along.map((at) => thin + row * reach * swell(at));
    const sides = Array.from({ length: echoes * 2 }, (_, j) => {
      const share = (Math.floor(j / 2) + 1) / (echoes + 0.5);
      const side = j % 2 ? 1 : -1;
      return ribbon(
        middle.map((y, k) => y + side * (half[k] + (row / 2 - half[k]) * share)),
        middle.map(() => thin)
      );
    });
    return ribbon(middle, half) + sides.join("");
  });
  return `<path fill="${hexOf(field)}" d="M0 0h${SIDE}v${SIDE}H0z"/><path fill="${INK}" transform="scale(${(SIDE / points).toFixed(4)} .5)" d="${paths.join("")}"/>`;
}

/** 去掉 XML 里不许出现的字符和落单的半个字，不然整张图打不开 */
const cleanText = (text: string) =>
  Array.from(text)
    .filter((char) => {
      const code = char.codePointAt(0)!;
      return code >= 32 && code !== 0xfffe && code !== 0xffff && !(code >= 0xd800 && code < 0xe000);
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
const escapeXml = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const MAX_GLYPHS = 60;
const MARGIN = 34;
const BOX = SIDE - MARGIN * 2;

/** 每个字大约占几个字宽。图里用不了随包的字体，只能估，宁可估宽一点 */
const WIDTHS: [RegExp, number][] = [
  [/\p{M}|\u200d|\ufe0f/u, 0],
  [/[ilIj.,:;'|! ]/, 0.32],
  [/[ftr()[\]/\-"]/, 0.43],
  [/[MW@%]/, 0.98],
  [/[mw&]/, 0.88],
  [/[cksvxyzJ]/, 0.54],
  [/[A-Z]/, 0.74],
  [/[\u0021-\u024f]/, 0.62],
  [/[\u0370-\u05ff]/, 0.72],
];
const widthOf = (char: string) => WIDTHS.find(([pattern]) => pattern.test(char))?.[1] ?? 1;
const measure = (text: string) => Array.from(text).reduce((sum, char) => sum + widthOf(char), 0);
/** 比这更宽的一个词要拆开，不然整行只能很小 */
const MAX_WORD = 9;

interface Piece {
  text: string;
  /** 前面断开会拆散一个词 */
  isInside: boolean;
}

/** 能断行的最小几块：中文一个字一块，西文一个词一块；标点跟着前一个字，前引号跟着后一个字 */
function piecesOf(title: string): Piece[] {
  const words = new Set<number>();
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter("zh", { granularity: "word" });
    for (const { index } of segmenter.segment(title)) words.add(index);
  }
  const pieces: Piece[] = [];
  let at = 0;
  for (const char of Array.from(title)) {
    const last = pieces[pieces.length - 1];
    const before = last ? Array.from(last.text).pop()! : " ";
    const isMark =
      (widthOf(char) === 0 || /[\s\p{P}>]/u.test(char)) && !/[\p{Ps}\p{Pi}<]/u.test(char);
    const isWestern = widthOf(char) < 1 && widthOf(before) < 1 && before !== " ";
    if (last && (isMark || isWestern || /[\p{Ps}\p{Pi}<\u200d]/u.test(before))) last.text += char;
    else pieces.push({ text: char, isInside: words.size > 0 && !words.has(at) });
    at += char.length;
  }
  return pieces.flatMap((piece) => {
    const width = measure(piece.text);
    if (width <= MAX_WORD) return [piece];
    const parts = Math.ceil(width / 6);
    const chars = Array.from(piece.text);
    return groups(chars.length, parts).map(([from, to], i) => ({
      text: chars.slice(from, to).join(""),
      isInside: i > 0,
    }));
  });
}

/** 一行字：宽、占多高、字脚离行底多远，都以字号为 1 */
function lineOf(text: string) {
  const isWestern = Array.from(text).every((char) => widthOf(char) < 1);
  const hasTail = /[gjpqyQ,;()]/.test(text);
  const foot = isWestern ? (hasTail ? 0.24 : 0.05) : hasTail ? 0.18 : 0.13;
  return {
    text,
    width: Math.max(0.3, measure(text)),
    size: 0,
    height: isWestern ? 0.84 + foot : 0.98,
    foot,
  };
}

type Line = ReturnType<typeof lineOf>;

/** 每行各自撑满宽度，挑字占地方最多的断法；不爱拆散词，也不爱最后剩一个字 */
function setType(title: string): Line[] {
  const pieces = piecesOf(title);
  const narrowest = Math.max(...pieces.map(({ text }) => measure(text.trim())));
  const whole = measure(title);
  // 两三个字的名字拆开也认得出
  const breakCost = whole > 3 ? 0.86 : 0.97;
  let best: Line[] = [];
  let bestScore = -1;
  // 按目标行宽从窄到宽各断一次；松一点的那次遇到词中间就提前换行
  for (let k = 0; k <= 120; k++) {
    const target = narrowest + (whole - narrowest) * (Math.floor(k / 2) / 60) ** 2;
    const keepsWords = k % 2 === 0;
    const texts = [""];
    let broken = 0;
    pieces.forEach(({ text, isInside }, i) => {
      let need = text;
      for (let j = i + 1; keepsWords && !isInside && pieces[j]?.isInside; j++)
        need += pieces[j].text;
      const line = texts[texts.length - 1];
      const fits = (more: string) => measure((line + more).trim()) <= target + 0.001;
      if (line && (!fits(text) || (!fits(need) && measure(need) <= target))) {
        texts.push(text);
        if (isInside) broken += 1;
      } else texts[texts.length - 1] += text;
    });
    const lines = texts.map((text) => lineOf(text.trim()));
    const widest = Math.max(...lines.map(({ width }) => width));
    // 行与行的大小不能差太多
    for (const line of lines) line.size = Math.min(BOX / line.width, (BOX / widest) * 1.7);
    const fit = Math.min(1, BOX / lines.reduce((sum, { size, height }) => sum + size * height, 0));
    for (const line of lines) line.size *= fit;
    const isOrphan = lines.length > 2 && Array.from(lines[lines.length - 1].text).length === 1;
    const area = lines.reduce(
      (sum, { width, size, height }) => sum + width * height * size ** 2,
      0
    );
    const score = area * breakCost ** broken * (isOrphan ? 0.7 : 1);
    if (score > bestScore) {
      bestScore = score;
      best = lines;
    }
  }
  return best;
}

/** 名字尽量大，铺满一整张；两三行又不够宽时错开排，占住对角 */
function drawType(title: string, field: string): string {
  const ground = `<path fill="${hexOf(field)}" d="M0 0h${SIDE}v${SIDE}H0z"/>`;
  const all = Array.from(cleanText(title));
  if (all.length === 0) return ground;
  const isCut = all.length > MAX_GLYPHS;
  const lines = setType(
    isCut
      ? `${all
          .slice(0, MAX_GLYPHS - 1)
          .join("")
          .trim()}…`
      : all.join("")
  );
  const widest = Math.max(...lines.map(({ width, size }) => width * size));
  const isStepped = lines.length > 1 && lines.length < 4 && widest < BOX * 0.8;
  let y = SIDE - MARGIN - lines.reduce((sum, { size, height }) => sum + size * height, 0);
  const rows = lines.map(({ text, size, height, foot }, i) => {
    y += size * height;
    const step = isStepped ? i / (lines.length - 1) : 0;
    const anchor = step === 0 ? "" : ` text-anchor="${step === 1 ? "end" : "middle"}"`;
    return `<text x="${short(MARGIN + BOX * step)}" y="${short(y - size * foot)}" font-size="${short(size)}"${anchor}>${escapeXml(text)}</text>`;
  });
  return `${ground}<g fill="${INK}" font-family="${FONT}" font-weight="900">${rows.join("")}</g>`;
}

/** 完整的 SVG，正方形 */
export function drawPlaylistArt(
  kind: PlaylistArtKind,
  { title, songs, field }: { title: string; songs: ArtSong[]; field: string }
): string {
  const art =
    kind === "stripes"
      ? drawStripes(songs)
      : kind === "lines"
        ? drawLines(songs, field)
        : drawType(title, field);
  return `<svg xmlns="http://www.w3.org/2000/svg" data-canto-art="${kind}" width="${SIDE}" height="${SIDE}" viewBox="0 0 ${SIDE} ${SIDE}">${art}</svg>`;
}

/** 逗号留着原样，省两成多；引号和括号编码掉，写进 CSS 的 url() 也不会断 */
export const toArtCover = (svg: string): string =>
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(svg)
    .replace(/%2C/g, ",")
    .replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);

export function artKindOf(cover?: string): PlaylistArtKind | null {
  if (!cover?.startsWith("data:image/svg+xml")) return null;
  const found = /data-canto-art(?:=|%3D)(?:"|%22)(stripes|lines|type)(?:"|%22)/.exec(cover);
  return (found?.[1] as PlaylistArtKind | undefined) ?? null;
}
