import * as THREE from "three";
import { currentCover } from "@/lib/media/demoCovers";
import { inkPalette, readCoverInk } from "@/lib/theme/coverInk";
import { engraveCanvas } from "@/services/discEngraver";
import type { ShelfItem } from "./shelf3dItems";

const SLEEVE_SIZE = 768;
const VINYL_SIZE = 1024;
const VINYL_GAP = 7;
const MAX_SCENE_TEXTURES = 16;

// Only successfully loaded covers enter this shared, bounded image cache.
// 一屏最多 11 张唱片、每张最多 4 个封面，上限要装得下一整屏
const MAX_COVER_IMAGES = 48;
const MAX_PENDING_COVER_IMAGES = 48;
const PENDING_COVER_TIMEOUT_MS = 15_000;
const FAILED_COVER_RETRY_MS = 60_000;
const MAX_FAILED_COVER_IMAGES = 48;

interface PendingCoverImageRequest {
  image: HTMLImageElement;
  callbacks: Set<() => void>;
  timeoutId: ReturnType<typeof setTimeout> | null;
}
const coverImageCache = new Map<string, HTMLImageElement>();
const pendingCoverImages = new Map<string, PendingCoverImageRequest>();
const failedCoverImages = new Map<string, number>();

/** 重新放到末尾（最近使用），超出上限时丢掉最久没用的 */
function remember<T>(cache: Map<string, T>, key: string, value: T, limit: number) {
  cache.delete(key);
  cache.set(key, value);
  while (cache.size > limit) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

function getOrLoadCoverImage(url: string, onLoaded: () => void): HTMLImageElement | null {
  const cachedImage = coverImageCache.get(url);
  if (cachedImage) {
    remember(coverImageCache, url, cachedImage, MAX_COVER_IMAGES);
    return cachedImage;
  }

  const failedAt = failedCoverImages.get(url);
  if (failedAt !== undefined) {
    if (Date.now() - failedAt < FAILED_COVER_RETRY_MS) return null;
    failedCoverImages.delete(url);
  }

  const pending = pendingCoverImages.get(url);
  if (pending) {
    pending.callbacks.add(onLoaded);
    return null;
  }
  if (pendingCoverImages.size >= MAX_PENDING_COVER_IMAGES) return null;

  const image = new Image();
  const request: PendingCoverImageRequest = {
    image,
    callbacks: new Set([onLoaded]),
    timeoutId: null,
  };
  pendingCoverImages.set(url, request);
  const release = () => {
    if (pendingCoverImages.get(url) !== request) return false;
    pendingCoverImages.delete(url);
    if (request.timeoutId !== null) clearTimeout(request.timeoutId);
    return true;
  };
  request.timeoutId = setTimeout(release, PENDING_COVER_TIMEOUT_MS);
  image.crossOrigin = "anonymous";
  image.src = currentCover(url);
  // 先在后台解码再画，快速翻动时不在绘制那一帧里现解大图
  image.decode().then(
    () => {
      if (!release()) return;
      remember(coverImageCache, url, image, MAX_COVER_IMAGES);
      request.callbacks.forEach((callback) => callback());
    },
    () => {
      if (release()) remember(failedCoverImages, url, Date.now(), MAX_FAILED_COVER_IMAGES);
    }
  );
  return null;
}

function createCanvas(size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  return { canvas, ctx: canvas.getContext("2d") };
}

function createTexture(canvas: HTMLCanvasElement, anisotropy = 1): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

/** 居中裁成正方形铺满 */
function drawCoverSquare(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  size: number
) {
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  const sx = (image.naturalWidth - side) / 2;
  const sy = (image.naturalHeight - side) / 2;
  ctx.drawImage(image, sx, sy, side, side, x, y, size, size);
}

/** 没有封面时的素色封套：压印的唱片纹路，左下角印名字 */
function drawPlainSleeve(ctx: CanvasRenderingContext2D, title: string) {
  const s = SLEEVE_SIZE;
  ctx.fillStyle = "#e3dac8";
  ctx.fillRect(0, 0, s, s);

  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(25, 23, 21, 0.10)";
  for (let r = s * 0.12; r < s * 0.46; r += 22) {
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  const margin = 60;
  ctx.font = `800 46px ${getComputedStyle(document.body).fontFamily || "sans-serif"}`;
  ctx.fillStyle = "#191715";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const lines = [""];
  for (const char of title) {
    const line = lines[lines.length - 1] + char;
    if (ctx.measureText(line).width <= s - margin * 2) {
      lines[lines.length - 1] = line;
    } else if (lines.length < 2) {
      lines.push(char.trimStart());
    } else {
      lines[1] = `${lines[1].slice(0, -1)}…`;
      break;
    }
  }
  lines.forEach((line, i) => {
    ctx.fillText(line, margin, s - margin - (lines.length - 1 - i) * 60);
  });
}

function paintSleeve(ctx: CanvasRenderingContext2D, item: ShelfItem, repaint: () => void) {
  const s = SLEEVE_SIZE;
  const tile = item.covers.length === 4 ? s / 2 : s;
  const images = item.covers.map((url) => getOrLoadCoverImage(url, repaint));
  // 四宫格要等全部到齐再画，免得和素色封套拼在一起；有图坏了就用第一张能用的
  if (images.length > 0 && images.every(Boolean)) {
    images.forEach((image, i) => {
      drawCoverSquare(ctx, image!, (i % 2) * tile, Math.floor(i / 2) * tile, tile);
    });
  } else {
    const first = images.find(Boolean);
    if (first) drawCoverSquare(ctx, first, 0, 0, s);
    else drawPlainSleeve(ctx, item.title);
  }

  // 左侧书脊折痕 + 一圈细边，深色封面也能从背景里分出来
  const fold = ctx.createLinearGradient(0, 0, 26, 0);
  fold.addColorStop(0, "rgba(255, 255, 255, 0.10)");
  fold.addColorStop(0.45, "rgba(0, 0, 0, 0.20)");
  fold.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = fold;
  ctx.fillRect(0, 0, 26, s);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.10)";
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, s - 3, s - 3);
}

/** 封套贴图，按最近使用保留一小批；封面到了会就地重画并通知 onPaint */
export function createSleeveStore(anisotropy: number, onPaint: (item: ShelfItem) => void) {
  // 按 id 存、逐项比封面：封面可能是很长的内嵌图片数据，不拿来拼键
  const cache = new Map<string, { item: ShelfItem; texture: THREE.CanvasTexture }>();
  const isSame = (a: ShelfItem, b: ShelfItem) =>
    a === b ||
    (a.title === b.title &&
      a.covers.length === b.covers.length &&
      a.covers.every((cover, i) => cover === b.covers[i]));
  return {
    get(item: ShelfItem): THREE.CanvasTexture {
      const cached = cache.get(item.id);
      cache.delete(item.id);
      if (cached && isSame(cached.item, item)) {
        cache.set(item.id, cached);
        return cached.texture;
      }
      cached?.texture.dispose();
      const { canvas, ctx } = createCanvas(SLEEVE_SIZE);
      const texture = createTexture(canvas, anisotropy);
      cache.set(item.id, { item, texture });
      const paint = () => {
        if (!ctx || cache.get(item.id)?.texture !== texture) return;
        paintSleeve(ctx, item, paint);
        texture.needsUpdate = true;
        onPaint(item);
      };
      paint();
      return texture;
    },
    trim(inUse: Set<THREE.Texture | null>) {
      for (const [id, { texture }] of cache) {
        if (cache.size <= MAX_SCENE_TEXTURES) return;
        if (inUse.has(texture)) continue;
        cache.delete(id);
        texture.dispose();
      }
    },
    dispose() {
      cache.forEach(({ texture }) => texture.dispose());
      cache.clear();
    },
  };
}

/** 封套里抽出来的唱片：印着封套的颜色，用一根线刻出封套的画面 */
export function createVinyl(anisotropy: number) {
  const { canvas, ctx } = createCanvas(VINYL_SIZE);
  const texture = createTexture(canvas, anisotropy);
  texture.center.set(0.5, 0.5);
  const c = VINYL_SIZE / 2;
  let latest = 0;

  const drawBlank = (field: string) => {
    if (!ctx) return;
    ctx.fillStyle = `rgb(${field})`;
    ctx.fillRect(0, 0, VINYL_SIZE, VINYL_SIZE);
    ctx.strokeStyle = "#191715";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(c, c, c - 2, 0, Math.PI * 2);
    ctx.stroke();
    texture.needsUpdate = true;
  };

  return {
    texture,
    paint(sleeve: THREE.CanvasTexture, field: string) {
      if (!ctx) return;
      const turn = ++latest;
      drawBlank(field);
      const size = { size: VINYL_SIZE, gap: VINYL_GAP };
      void engraveCanvas(sleeve.image as HTMLCanvasElement, size).then((bitmap) => {
        // 刻的时候可能已经翻到下一张
        if (!bitmap || turn !== latest) return;
        drawBlank(field);
        ctx.drawImage(bitmap, 0, 0);
        texture.needsUpdate = true;
      });
    },
  };
}

/** 唱片面上的反光：盘子在转，反光留在原地 */
export function createVinylSheenTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(256);
  if (ctx) {
    const sheen = ctx.createConicGradient(0.5, 128, 128);
    const stops: [number, number][] = [
      [0, 0.02],
      [0.08, 0.2],
      [0.16, 0.02],
      [0.5, 0.02],
      [0.58, 0.14],
      [0.66, 0.02],
      [1, 0.02],
    ];
    stops.forEach(([at, alpha]) => sheen.addColorStop(at, `rgba(255, 255, 255, ${alpha})`));
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 256, 256);
  }
  return createTexture(canvas);
}

/** 影子的淡出：贴着地面最实，往下很快消失 */
export function createShadowFade(strength: number): THREE.DataTexture {
  const rows = 64;
  const data = new Uint8Array(rows * 4);
  for (let y = 0; y < rows; y += 1) {
    const t = Math.max(0, 1 - y / (rows * 0.2));
    data.fill(Math.round(255 * strength * t * t), y * 4, y * 4 + 4);
  }
  const texture = new THREE.DataTexture(data, 1, rows, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

let samplerContext: CanvasRenderingContext2D | null | undefined;

/** 封面 → 背后色带的颜色，规则与全站一致；直接从原图取，不从显卡回读整张封套 */
export function sampleSleeveField(item: ShelfItem): string {
  if (samplerContext === undefined) {
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 32;
    samplerContext = canvas.getContext("2d", { willReadFrequently: true });
  }
  const ctx = samplerContext;
  const plain = inkPalette(null).field.join(" ");
  if (!ctx) return plain;
  try {
    ctx.clearRect(0, 0, 32, 32);
    const tile = item.covers.length === 4 ? 16 : 32;
    item.covers.forEach((url, i) => {
      const image = coverImageCache.get(url);
      if (image) ctx.drawImage(image, (i % 2) * tile, Math.floor(i / 2) * tile, tile, tile);
    });
    return inkPalette(readCoverInk(ctx.getImageData(0, 0, 32, 32).data)).field.join(" ");
  } catch {
    return plain;
  }
}
