/**
 * 每帧都一样、画起来又费劲的部分（模糊阴影、扫描线），先画在一张离屏画布上，之后直接贴。
 */
export interface Layer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

/** 没有画布可用时返回 null，调用方退回逐帧直接画 */
export function createLayer(width: number, height: number): Layer | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  const ctx = canvas.getContext("2d");
  return ctx && { canvas, ctx };
}

let fontVersion = 0;
let isWatchingFonts = false;

/** 网页字体下载好就加一：先用替代字体画下的字要重画 */
export function currentFontVersion(): number {
  if (!isWatchingFonts && typeof document !== "undefined" && document.fonts?.addEventListener) {
    isWatchingFonts = true;
    document.fonts.addEventListener("loadingdone", () => {
      fontVersion += 1;
    });
  }
  return fontVersion;
}

const scanlines = new Map<string, HTMLCanvasElement | null>();

/** 每隔几像素一条很淡的横线：只烘一列，拉满整宽 */
export function drawScanlines(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  dpr: number,
  color: string,
  step: number
): void {
  const key = `${height}|${dpr}|${color}|${step}`;
  let column = scanlines.get(key);
  if (column === undefined) {
    const layer = createLayer(1, height * dpr);
    if (layer) {
      layer.ctx.scale(1, dpr);
      layer.ctx.fillStyle = color;
      for (let y = 0; y < height; y += step) layer.ctx.fillRect(0, y, 1, 1);
    }
    // 只有改窗口大小才会换，留最近几种就够
    if (scanlines.size > 8) scanlines.clear();
    column = layer?.canvas ?? null;
    scanlines.set(key, column);
  }
  if (!column) return;
  ctx.drawImage(column, 0, 0, width + 1, column.height / dpr);
}

/** 字先写大一点再缩着贴，转起来边缘才不毛 */
const TEXT_DETAIL = 1.5;

interface TextLook {
  font: string;
  color: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  letterSpacing?: string;
  /** 比画面密多少倍 */
  detail?: number;
}
interface TextSprite {
  canvas: HTMLCanvasElement;
  /** 图的左上角相对落笔点，和图的大小（画面像素） */
  x: number;
  y: number;
  width: number;
  height: number;
}

const words = new Map<string, TextSprite | null>();
const MAX_WORDS = 96;

function bakeText(text: string, look: TextLook, scale: number): TextSprite | null {
  const probe = createLayer(1, 1);
  if (!probe) return null;
  const dress = ({ ctx }: Layer) => {
    ctx.font = look.font;
    ctx.textRendering = "geometricPrecision";
    ctx.textAlign = look.align ?? "left";
    ctx.textBaseline = look.baseline ?? "alphabetic";
    ctx.letterSpacing = look.letterSpacing ?? "0px";
    ctx.fillStyle = look.color;
  };
  dress(probe);
  const box = probe.ctx.measureText(text);
  const left = Math.ceil(box.actualBoundingBoxLeft ?? 0) + 2;
  const top = Math.ceil(box.actualBoundingBoxAscent ?? 0) + 2;
  const width = left + Math.ceil(box.actualBoundingBoxRight ?? box.width) + 2;
  const height = top + Math.ceil(box.actualBoundingBoxDescent ?? 0) + 2;
  const layer = createLayer(width * scale, height * scale);
  if (!layer) return null;
  layer.ctx.scale(scale, scale);
  dress(layer);
  layer.ctx.fillText(text, left, top);
  return {
    canvas: layer.canvas,
    x: -left,
    y: -top,
    width: layer.canvas.width / scale,
    height: layer.canvas.height / scale,
  };
}

/**
 * 内容不变、但一直在转或缩放的字。直接写的话，每换一个角度浏览器都要把字形重描一遍，很慢；
 * 这里只写一次，之后贴图。明暗用 ctx.globalAlpha，颜色写满不透明的。
 */
export function drawFixedText(
  ctx: CanvasRenderingContext2D,
  dpr: number,
  text: string,
  x: number,
  y: number,
  look: TextLook
): void {
  const scale = dpr * (look.detail ?? TEXT_DETAIL);
  const key = [
    text,
    look.font,
    look.color,
    look.align,
    look.baseline,
    scale,
    currentFontVersion(),
  ].join("|");
  let sprite = words.get(key);
  if (sprite === undefined) {
    sprite = bakeText(text, look, scale);
    if (words.size >= MAX_WORDS) words.delete(words.keys().next().value!);
    words.set(key, sprite);
  }
  if (!sprite) return;
  ctx.drawImage(sprite.canvas, x + sprite.x, y + sprite.y, sprite.width, sprite.height);
}

interface Label {
  at: DOMMatrix;
  lines: readonly string[];
  color: string;
}

/**
 * 每帧都换数字、又一直在转的小字：先端端正正写在一张纸上，再一块块转过去贴。
 * 一帧里先 add 再 flush 一次。
 */
export class LabelSheet {
  private readonly labels: Label[] = [];
  private layer: Layer | null = null;
  private key = "";

  /** 一块字的大小、行距和字体；落笔点是第一行的左端 */
  constructor(
    private readonly look: { font: string; width: number; lineHeight: number; lines: number }
  ) {}

  add(ctx: CanvasRenderingContext2D, color: string, lines: readonly string[]): void {
    this.labels.push({ at: ctx.getTransform(), color, lines });
  }

  flush(ctx: CanvasRenderingContext2D, dpr: number): void {
    const { labels } = this;
    if (!labels.length) return;
    const { font, width, lineHeight } = this.look;
    const scale = dpr * TEXT_DETAIL;
    const height = lineHeight * (this.look.lines + 1);
    const columns = 6;
    const rows = Math.ceil(labels.length / columns);
    // 每格占整数个像素，贴的时候才不会串到隔壁
    const cellW = Math.ceil(width * scale);
    const cellH = Math.ceil(height * scale);
    const key = `${cellW}|${cellH}|${rows}`;
    if (key !== this.key) {
      this.key = key;
      this.layer = createLayer(cellW * columns, cellH * rows);
    }
    const sheet = this.layer;
    if (sheet) {
      sheet.ctx.setTransform(1, 0, 0, 1, 0, 0);
      sheet.ctx.clearRect(0, 0, sheet.canvas.width, sheet.canvas.height);
      sheet.ctx.font = font;
      // 字距按真实宽度排，不凑整数像素，和直接画在画面上一样
      sheet.ctx.textRendering = "geometricPrecision";
      labels.forEach(({ color, lines }, index) => {
        const left = (index % columns) * cellW;
        const top = Math.floor(index / columns) * cellH;
        sheet.ctx.setTransform(scale, 0, 0, scale, left, top);
        sheet.ctx.fillStyle = color;
        lines.forEach((line, row) => sheet.ctx.fillText(line, 1, lineHeight * (row + 1)));
      });
      ctx.save();
      labels.forEach(({ at }, index) => {
        ctx.setTransform(at);
        ctx.drawImage(
          sheet.canvas,
          (index % columns) * cellW,
          Math.floor(index / columns) * cellH,
          cellW,
          cellH,
          -1,
          -lineHeight,
          cellW / scale,
          cellH / scale
        );
      });
      ctx.restore();
    }
    labels.length = 0;
  }
}

/** 一格里字的位置，都是字号的倍数：格宽、格高、基线 */
const CELL = { width: 1.2, height: 1.5, baseline: 1.1 };
const ATLAS_COLUMNS = 12;

/**
 * 一整屏大小一直在变的同一套字：先按最大的字号写好一张，用的时候缩着贴。
 * 要别的颜色就整张染一次，不必逐字上色。
 */
export class GlyphAtlas {
  private readonly cells = new Map<string, number>();
  private white: Layer | null = null;
  private tinted: Layer | null = null;
  private tint = "";
  private key = "";

  constructor(glyphs: string) {
    for (const glyph of glyphs) if (!this.cells.has(glyph)) this.cells.set(glyph, this.cells.size);
  }

  /** 每帧画之前叫一次；画布建不出来时返回 false */
  prepare(size: number, fontOf: (size: number) => string, color: string): boolean {
    const font = fontOf(size);
    const key = `${font}|${currentFontVersion()}`;
    if (key !== this.key) {
      this.key = key;
      this.tint = "";
      const width = Math.ceil(size * CELL.width) * ATLAS_COLUMNS;
      const height = Math.ceil(size * CELL.height) * Math.ceil(this.cells.size / ATLAS_COLUMNS);
      this.white = createLayer(width, height);
      this.tinted = createLayer(width, height);
      if (this.white) {
        const { ctx } = this.white;
        ctx.font = font;
        ctx.textAlign = "center";
        ctx.fillStyle = "#fff";
        for (const [glyph, cell] of this.cells) {
          const { left, top, width: w } = this.cellAt(cell, size);
          ctx.fillText(glyph, left + w / 2, top + size * CELL.baseline);
        }
      }
    }
    if (!this.white || !this.tinted) return false;
    if (color !== this.tint) {
      this.tint = color;
      const { canvas, ctx } = this.tinted;
      ctx.globalCompositeOperation = "copy";
      ctx.drawImage(this.white.canvas, 0, 0);
      ctx.globalCompositeOperation = "source-in";
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    return true;
  }

  /** x 是字的中线，y 是基线，fontSize 是画面上的字号 */
  draw(
    ctx: CanvasRenderingContext2D,
    glyph: string,
    x: number,
    y: number,
    fontSize: number,
    size: number,
    isWhite = false
  ): void {
    const cell = this.cells.get(glyph);
    const layer = isWhite ? this.white : this.tinted;
    if (cell === undefined || !layer) return;
    const { left, top, width, height } = this.cellAt(cell, size);
    const ratio = fontSize / size;
    ctx.drawImage(
      layer.canvas,
      left,
      top,
      width,
      height,
      x - (width / 2) * ratio,
      y - size * CELL.baseline * ratio,
      width * ratio,
      height * ratio
    );
  }

  private cellAt(cell: number, size: number) {
    const width = Math.ceil(size * CELL.width);
    const height = Math.ceil(size * CELL.height);
    return {
      left: (cell % ATLAS_COLUMNS) * width,
      top: Math.floor(cell / ATLAS_COLUMNS) * height,
      width,
      height,
    };
  }
}
