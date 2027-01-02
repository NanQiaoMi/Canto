import { relayedCover } from "@/lib/media/coverRelay";
import { currentCover } from "@/lib/media/demoCovers";
import { formatArtist } from "@/lib/library/artistName";
import { sideText, songSeconds, type TapeSide } from "@/lib/library/mixtape";
import { dayText } from "@/lib/stats/report";
import { formatTime } from "@/utils/formatTime";

const W = 1600;
const PAD = 100;
const INNER = W - PAD * 2;
const COVER = 460;
const TOP = COVER + 160;
const SPINE = 130;
const GUTTER = 64;
const HALF = (INNER - GUTTER) / 2;
const ROW = 58;
/** 一面的字母、时间和量条占的高度，曲目从这里往下排 */
const HEAD = 200;
/** 有的手机画布最多 1677 万像素、一边最多 16384 */
const MAX_PIXELS = 16_000_000;
const MAX_SIDE = 16_000;
/** 再多就缩得看不清字了 */
export const MAX_CARD_SONGS = 400;

/** 存出去的图不分昼夜 */
const PAPER = "#F5F1E8";
const SHEET = "#FFFDF8";
const INK = "#191715";
const SOFT = "#5C564E";

export interface TapeCard {
  name: string;
  note: string;
  sides: TapeSide[];
  sideMinutes: number;
  /** 总时长和首数，写在书脊上 */
  total: string;
  /** YYYY-MM-DD */
  date: string;
  /** 这张歌单自己的颜色，CSS 写法 */
  field: string;
  spot: string;
}

export type CardMark =
  | {
      kind: "rect";
      x: number;
      y: number;
      width: number;
      height: number;
      color: string;
      alpha: number;
    }
  | {
      kind: "text";
      text: string;
      x: number;
      /** 基线 */
      y: number;
      size: number;
      weight: number;
      color: string;
      width: number;
      isRight?: boolean;
    }
  | { kind: "cover"; x: number; y: number; size: number };

export type Measure = (text: string, size: number, weight: number) => number;

const block = (
  [x, y, width, height]: [number, number, number, number],
  color: string,
  alpha = 1
): CardMark => ({ kind: "rect", x, y, width, height, color, alpha });

/** 放不下就截断加省略号 */
function clip(text: string, width: number, size: number, weight: number, measure: Measure): string {
  if (measure(text, size, weight) <= width) return text;
  const chars = Array.from(text);
  let low = 0;
  let high = chars.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (measure(`${chars.slice(0, middle).join("")}…`, size, weight) <= width) low = middle;
    else high = middle - 1;
  }
  return `${chars.slice(0, low).join("").trimEnd()}…`;
}

/** 折行：西文按词，中文按字，比一行还长的词拆开 */
function wrap(text: string, width: number, size: number, weight: number, measure: Measure) {
  const fits = (line: string) => measure(line.trimEnd(), size, weight) <= width;
  const lines: string[] = [];
  let line = "";
  const add = (piece: string) => {
    if (fits(line + piece)) line += piece;
    else {
      if (line.trim()) lines.push(line.trim());
      line = piece.trimStart();
    }
  };
  for (const word of text.match(/[\u2e80-\uffff]|[^\s\u2e80-\uffff]+|\s+/g) ?? []) {
    if (fits(word)) add(word);
    else for (const char of Array.from(word)) add(char);
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

/** 歌单名尽量大；缩到最小还放不下，最后一行截断 */
function fitName(name: string, width: number, height: number, measure: Measure) {
  const smallest = 60;
  for (let size = 200; size >= smallest; size -= 4) {
    const lines = wrap(name, width, size, 900, measure);
    const isBroken = lines.length > 4 || lines.length * size * 1.08 > height;
    if (!isBroken) return { size, lines };
  }
  const count = Math.floor(height / (smallest * 1.08));
  const lines = wrap(name, width, smallest, 900, measure);
  const last = clip(lines.slice(count - 1).join(""), width, smallest, 900, measure);
  return { size: smallest, lines: [...lines.slice(0, count - 1), last] };
}

/** 一面：大字母，旁边是量条和时间，下面是曲目。columns 是曲目排成几列 */
function layoutSide(
  side: TapeSide,
  { x, y, width, columns }: { x: number; y: number; width: number; columns: 1 | 2 },
  card: TapeCard,
  measure: Measure
): { marks: CardMark[]; height: number } {
  const marks: CardMark[] = [];
  const text = (
    value: string,
    at: { x: number; y: number; width: number },
    [size, weight, color]: [number, number, string],
    isRight = false
  ) => {
    const shown = clip(value, at.width, size, weight, measure);
    marks.push({ kind: "text", text: shown, ...at, size, weight, color, isRight });
    return measure(shown, size, weight);
  };

  const letter = text(side.name, { x, y: y + 148, width: width / 2 }, [208, 900, card.spot]);
  const left = x + letter + 32;
  const rest = x + width - left;
  marks.push(block([left, y, rest, 40], INK, 0.14));
  const scale = rest / Math.max(card.sideMinutes * 60, side.seconds);
  let at = left;
  for (const { song } of side.songs) {
    const length = songSeconds(song) * scale;
    // 每首之间留一道纸色的缝；太短的也要看得见
    if (length > 0) marks.push(block([at, y, Math.max(1, length - 3), 40], card.field));
    at += length;
  }
  const said = wrap(sideText(side), rest, 28, 700, measure);
  if (side.unknown > 0) said.push(`${side.unknown} 首不知道多长，没算进去`);
  said
    .slice(0, 3)
    .forEach((line, i) => text(line, { x: left, y: y + 82 + i * 36, width: rest }, [28, 700, INK]));

  const listTop = y + HEAD;
  marks.push(block([x, listTop - 20, width, 5], INK));
  const perColumn = Math.ceil(side.songs.length / columns);
  const columnWidth = (width - GUTTER * (columns - 1)) / columns;
  side.songs.forEach(({ song }, i) => {
    const cx = x + Math.floor(i / perColumn) * (columnWidth + GUTTER);
    const top = listTop + (i % perColumn) * ROW;
    const baseline = top + 26;
    const seconds = songSeconds(song);
    text(`${i + 1}`, { x: cx, y: baseline, width: 56 }, [28, 400, SOFT]);
    text(
      seconds ? formatTime(seconds) : "没算",
      { x: cx + columnWidth, y: baseline, width: 120 },
      [28, 400, SOFT],
      true
    );
    const room = columnWidth - 60 - 120;
    const used = text(song.title || "没有歌名", { x: cx + 60, y: baseline, width: room }, [
      32,
      700,
      INK,
    ]);
    // 歌名旁边还有地方才写歌手
    if (song.artist && room - used > 110)
      text(
        formatArtist(song.artist),
        { x: cx + 60 + used + 18, y: baseline, width: room - used - 18 },
        [26, 400, SOFT]
      );
    marks.push(block([cx, top + ROW - 16, columnWidth, 1.5], INK, 0.18));
  });
  return { marks, height: HEAD + perColumn * ROW };
}

/** 把卡片排好，只算位置不画：封面一栏、书脊一条、那句话、一面一面的曲目、日期 */
export function layoutTapeCard(
  card: TapeCard,
  measure: Measure
): { width: number; height: number; marks: CardMark[] } {
  const marks: CardMark[] = [
    block([0, 0, W, TOP], card.field),
    { kind: "cover", x: PAD, y: 80, size: COVER },
  ];
  const nameLeft = PAD + COVER + 60;
  const nameWidth = W - PAD - nameLeft;
  const { size, lines } = fitName(card.name, nameWidth, COVER, measure);
  lines.forEach((line, i) =>
    marks.push({
      kind: "text",
      text: line,
      x: nameLeft,
      y: 80 + COVER - size * 0.12 - (lines.length - 1 - i) * size * 1.08,
      size,
      weight: 900,
      color: INK,
      width: nameWidth,
    })
  );

  const totalWidth = measure(card.total, 34, 700);
  const spineText = { kind: "text", y: TOP + 82, color: PAPER } as const;
  const spineRoom = INNER - totalWidth - 48;
  marks.push(
    block([0, TOP, W, SPINE], INK),
    {
      ...spineText,
      text: clip(card.name, spineRoom, 50, 900, measure),
      x: PAD,
      size: 50,
      weight: 900,
      width: spineRoom,
    },
    {
      ...spineText,
      text: card.total,
      x: W - PAD,
      size: 34,
      weight: 700,
      width: totalWidth,
      isRight: true,
    }
  );

  let y = TOP + SPINE + 80;
  if (card.note) {
    const all = wrap(card.note, INNER, 46, 700, measure);
    // 平台带来的简介可能很长，只印前五行
    const shown = all.length > 5 ? [...all.slice(0, 4), `${all[4].slice(0, -1)}…`] : all;
    shown.forEach((line, i) =>
      marks.push({
        kind: "text",
        text: line,
        x: PAD,
        y: y + 42 + i * 64,
        size: 46,
        weight: 700,
        color: INK,
        width: INNER,
      })
    );
    y += shown.length * 64 + 70;
  }

  for (let i = 0; i < card.sides.length; i += 2) {
    const pair = card.sides.slice(i, i + 2);
    const blocks = pair.map((side, k) => {
      const isWide = pair.length === 1;
      const place = { x: PAD + k * (HALF + GUTTER), y, width: isWide ? INNER : HALF };
      const columns = isWide && side.songs.length > 3 ? 2 : 1;
      return layoutSide(side, { ...place, columns }, card, measure);
    });
    marks.push(...blocks.flatMap((item) => item.marks));
    y += Math.max(...blocks.map(({ height }) => height)) + 64;
  }

  const foot = { kind: "text", y: y + 36, size: 30, weight: 700, color: INK } as const;
  marks.push(
    {
      ...foot,
      text: `${dayText(card.date)}排好，一面 ${card.sideMinutes} 分钟`,
      x: PAD,
      width: INNER - 200,
    },
    { ...foot, text: "CANTO", x: W - PAD, width: 180, isRight: true }
  );
  return { width: W, height: Math.ceil(y + 110), marks };
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    // 图床一直不回话时不让人干等
    const timer = setTimeout(() => resolve(null), 8000);
    const done = (result: HTMLImageElement | null) => {
      clearTimeout(timer);
      resolve(result);
    };
    image.crossOrigin = "anonymous";
    image.referrerPolicy = "no-referrer";
    image.onload = () => done(image.naturalWidth > 0 ? image : null);
    image.onerror = () => done(null);
    image.src = src;
  });
}

/** 图床不让读像素时改走本站中转，不然整张图都存不出来 */
async function loadCover(saved: string): Promise<HTMLImageElement | null> {
  const cover = currentCover(saved);
  const relay = relayedCover(cover);
  return (await loadImage(cover)) ?? (relay ? loadImage(relay) : null);
}

type CoverMark = Extract<CardMark, { kind: "cover" }>;

function drawCover(context: CanvasRenderingContext2D, mark: CoverMark, images: HTMLImageElement[]) {
  const { x, y, size } = mark;
  context.fillStyle = SHEET;
  context.fillRect(x, y, size, size);
  if (images.length === 0) {
    // 没有封面：一张空唱片
    context.strokeStyle = INK;
    context.lineWidth = 3;
    for (const radius of [0.4, 0.34, 0.28, 0.22, 0.12, 0.02]) {
      context.beginPath();
      context.arc(x + size / 2, y + size / 2, size * radius, 0, Math.PI * 2);
      context.stroke();
    }
    return;
  }
  const across = images.length >= 4 ? 2 : 1;
  const cell = size / across;
  images.slice(0, across * across).forEach((image, i) => {
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    context.drawImage(
      image,
      (image.naturalWidth - side) / 2,
      (image.naturalHeight - side) / 2,
      side,
      side,
      x + (i % across) * cell,
      y + Math.floor(i / across) * cell,
      cell,
      cell
    );
  });
}

/** 画成 PNG，画不出来就抛错。isCoverLost：有封面但没取到，印的是空唱片 */
export async function drawTapeCard(card: TapeCard, covers: string[]) {
  const images = (await Promise.all(covers.slice(0, 4).map(loadCover))).filter(
    (image) => image !== null
  );
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas unavailable");
  const family = getComputedStyle(document.body).fontFamily;
  // 页面上还没用过的粗细，画布不会等它；字体一直读不到就用系统的
  const fonts = [400, 700, 900].map((weight) => document.fonts?.load(`${weight} 32px ${family}`));
  await Promise.race([Promise.allSettled(fonts), new Promise((done) => setTimeout(done, 1500))]);
  const setFont = (size: number, weight: number) => {
    context.font = `${weight} ${size}px ${family}`;
  };
  const { width, height, marks } = layoutTapeCard(card, (text, size, weight) => {
    setFont(size, weight);
    return context.measureText(text).width;
  });
  const scale = Math.min(1, MAX_SIDE / height, Math.sqrt(MAX_PIXELS / (width * height)));
  canvas.width = Math.floor(width * scale);
  canvas.height = Math.floor(height * scale);
  context.scale(scale, scale);
  context.imageSmoothingQuality = "high";
  context.fillStyle = PAPER;
  context.fillRect(0, 0, width, height);
  for (const mark of marks) {
    if (mark.kind === "cover") {
      drawCover(context, mark, images);
      continue;
    }
    context.fillStyle = mark.color;
    if (mark.kind === "rect") {
      context.globalAlpha = mark.alpha;
      context.fillRect(mark.x, mark.y, mark.width, mark.height);
      context.globalAlpha = 1;
      continue;
    }
    setFont(mark.size, mark.weight);
    context.textAlign = mark.isRight ? "right" : "left";
    context.fillText(mark.text, mark.x, mark.y);
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("picture failed");
  return { blob, isCoverLost: covers.length > 0 && images.length === 0 };
}

/** 去掉 Windows 文件名不认的字符 */
export const cardFileName = (name: string): string =>
  `${name.replace(/[\\/:*?"<>|\p{Cc}]/gu, "_").trim() || "歌单"} 混音带.png`;
