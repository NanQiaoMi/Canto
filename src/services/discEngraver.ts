import { relayedCover } from "@/lib/media/coverRelay";
import { currentCover } from "@/lib/media/demoCovers";
import { createAudioWorker } from "@/lib/audio/workerCapabilities";
import { COVER_SAMPLES, loudnessOf } from "@/lib/disc/engrave";
import { loudnessOfSong, rememberLoudness } from "@/lib/audio/loudnessBook";
import type {
  EngraveRequest,
  EngraveResponse,
  LoudnessRequest,
  SpineArtRequest,
} from "@/lib/disc/engrave.worker";
import { grooveOf, type Groove } from "@/lib/disc/groove";
import { discName } from "@/lib/disc/pattern";
import { inkPalette, readCoverInk, type Rgb } from "@/lib/theme/coverInk";
import { getOfflineAudio, getStoredMusic } from "@/services/localMusicStorage";
import { isPlaceholderCover } from "@/utils/placeholderCover";

export interface DiscSong {
  id: string;
  cover?: string;
  /** 没有封面时，刻纹按歌名和歌手算 */
  title?: string;
  artist?: string;
}

export interface DiscSize {
  /** 画布边长（实际像素） */
  size: number;
  /** 圈距（实际像素） */
  gap: number;
}

export interface EngravedDisc {
  bitmap: ImageBitmap;
  /** 这张封面自己的色块颜色；没有封面时是品牌陶土橙 */
  field: Rgb;
}

/** 已刻好的唱片最多占这么多像素（约 64 MB），超过就从最久没用的开始丢 */
const MAX_CACHED_PIXELS = 16_000_000;
const MAX_LOUDNESS = 40;
/** 只要包络，不要音质：低采样率解码，内存省五倍 */
const DECODE_RATE = 8000;
/** 头一回还要量有多响：8000 会漏掉高音，最多量轻 1.3 分贝，16000 差不到 0.5 */
const WEIGH_RATE = 16_000;
/** 比这更长的录音（秒）不换高的，免得占太多内存 */
const LONGEST_TO_WEIGH_FINELY = 20 * 60;
/** 再大的文件解码一次要占太多内存，就刻平滑的线 */
const MAX_AUDIO_BYTES = 160 * 1024 * 1024;
/** 新页面先画出来再读封面：几张一起解码会把换页那一帧拖长 */
const READ_AFTER_MS = 32;

const discs = new Map<string, EngravedDisc>();
const running = new Map<string, Promise<EngravedDisc | null>>();
const loudness = new Map<string, Uint8Array | null>();
/** 拉直的线，或者画不出来的原因：本机没有音频，还是有但读不出来 */
export type GrooveResult = Groove | "missing" | "unreadable";
const grooves = new Map<string, GrooveResult>();

/** 读不出来的封面，当作没有封面 */
const brokenCovers = new Set<string>();

const isRealCover = (cover: string | undefined): cover is string =>
  Boolean(cover) &&
  !brokenCovers.has(cover!) &&
  !cover!.includes("default-cover") &&
  !isPlaceholderCover(cover!) &&
  !/^(stored|local):/.test(cover!);

// 内嵌封面是几十万字的 data: 地址，取头尾和长度就够区分
const pictureKey = ({ cover, ...song }: DiscSong) =>
  isRealCover(cover)
    ? `${cover.length}:${cover.slice(0, 80)}:${cover.slice(-80)}`
    : `name:${discName(song)}`;
const keyOf = (song: DiscSong, { size, gap }: DiscSize, sound: Uint8Array | null) =>
  `${sound ? song.id : ""}|${size}|${gap.toFixed(1)}|${pictureKey(song)}`;

/** 已经刻好的，立刻可用；带声音的优先 */
export function peekDisc(song: DiscSong, size: DiscSize): EngravedDisc | null {
  const sound = loudness.get(song.id) ?? null;
  const key = [keyOf(song, size, sound), keyOf(song, size, null)].find((item) => discs.has(item));
  if (!key) return null;
  const disc = discs.get(key)!;
  discs.delete(key);
  discs.set(key, disc);
  return disc;
}

/** 这张封面刻过的别的尺寸里最大的一张：新尺寸刻好之前先放大顶着，换页时唱片不会空一下 */
export function peekSimilarDisc(song: DiscSong): EngravedDisc | null {
  const picture = `|${pictureKey(song)}`;
  let best: EngravedDisc | null = null;
  for (const [key, disc] of discs) {
    if (!key.endsWith(picture) || !(key.startsWith("|") || key.startsWith(`${song.id}|`))) continue;
    if (!best || disc.bitmap.width > best.bitmap.width) best = disc;
  }
  return best;
}

function remember(key: string, disc: EngravedDisc): void {
  discs.set(key, disc);
  let pixels = 0;
  for (const { bitmap } of discs.values()) pixels += bitmap.width * bitmap.height;
  for (const [oldest, { bitmap }] of discs) {
    if (pixels <= MAX_CACHED_PIXELS || oldest === key) break;
    pixels -= bitmap.width * bitmap.height;
    // 不主动 close：可能有组件正要把它画上去，交给垃圾回收
    discs.delete(oldest);
  }
}

let worker: Worker | null | undefined;
let nextId = 1;
const waiting = new Map<number, (reply: EngraveResponse | null) => void>();

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  worker = createAudioWorker(
    () => new Worker(new URL("../lib/disc/engrave.worker.ts", import.meta.url), { type: "module" })
  );
  if (worker) {
    worker.onmessage = ({ data }: MessageEvent<EngraveResponse>) => {
      waiting.get(data.id)?.("error" in data ? null : data);
      waiting.delete(data.id);
    };
    worker.onerror = () => {
      waiting.forEach((resolve) => resolve(null));
      waiting.clear();
    };
  }
  return worker;
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.referrerPolicy = "no-referrer";
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });

function samplePixels(
  source: CanvasImageSource,
  width: number,
  height: number
): Uint8ClampedArray | null {
  const canvas = document.createElement("canvas");
  canvas.width = COVER_SAMPLES;
  canvas.height = COVER_SAMPLES;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  const side = Math.min(width, height);
  const [x, y] = [(width - side) / 2, (height - side) / 2];
  context.imageSmoothingQuality = "high";
  context.drawImage(source, x, y, side, side, 0, 0, COVER_SAMPLES, COVER_SAMPLES);
  try {
    return context.getImageData(0, 0, COVER_SAMPLES, COVER_SAMPLES).data;
  } catch {
    return null;
  }
}

/** 封面居中裁成正方形取样；图床不允许读像素时，改走本站的图片中转 */
export async function readCover(saved: string | undefined): Promise<Uint8ClampedArray | null> {
  if (!isRealCover(saved)) return null;
  const cover = currentCover(saved);
  const relay = relayedCover(cover);
  const image = (await loadImage(cover)) ?? (relay ? await loadImage(relay) : null);
  if (!image?.naturalWidth) return null;
  return samplePixels(image, image.naturalWidth, image.naturalHeight);
}

function ask(
  target: Worker,
  request: Omit<EngraveRequest, "id"> | Omit<SpineArtRequest, "id"> | Omit<LoudnessRequest, "id">,
  handOver: Transferable[] = []
) {
  return new Promise<EngraveResponse | null>((resolve) => {
    const id = nextId++;
    waiting.set(id, resolve);
    target.postMessage({ id, ...request }, handOver);
  });
}

/** 把一张读好的封面刻成一层书脊的画，深线和浅线各一份 */
export async function cutSpineArt(
  request: Omit<SpineArtRequest, "id" | "side">
): Promise<{ dark: Blob; light: Blob } | null> {
  const target = getWorker();
  const reply = target && (await ask(target, { ...request, side: COVER_SAMPLES }));
  return reply && "dark" in reply ? reply : null;
}

async function cut(
  target: Worker,
  size: DiscSize,
  pixels: Uint8ClampedArray | null,
  name: string,
  sound: Uint8Array | null
): Promise<ImageBitmap | null> {
  const reply = await ask(target, { ...size, pixels, name, loudness: sound });
  return reply && "bitmap" in reply ? reply.bitmap : null;
}

/** 照着一块画好的画布刻（唱片架的封套），不进缓存 */
export async function engraveCanvas(
  canvas: HTMLCanvasElement,
  size: DiscSize
): Promise<ImageBitmap | null> {
  const target = getWorker();
  if (!target) return null;
  return cut(target, size, samplePixels(canvas, canvas.width, canvas.height), "", null);
}

/** 在后台线程刻一张；同一张同时只刻一次。环境不支持或失败时是 null，界面显示素面唱片。 */
export function engraveDisc(song: DiscSong, size: DiscSize): Promise<EngravedDisc | null> {
  const sound = loudness.get(song.id) ?? null;
  const key = keyOf(song, size, sound);
  const ready = discs.get(key);
  if (ready) return Promise.resolve(ready);
  const inflight = running.get(key);
  if (inflight) return inflight;
  const target = getWorker();
  if (!target) return Promise.resolve(null);

  const job = (async () => {
    if (isRealCover(song.cover)) await new Promise((resolve) => setTimeout(resolve, READ_AFTER_MS));
    const pixels = await readCover(song.cover);
    if (!pixels && isRealCover(song.cover)) {
      brokenCovers.add(song.cover);
      return engraveDisc(song, size);
    }
    const { field } = inkPalette(pixels && readCoverInk(pixels));
    const bitmap = await cut(target, size, pixels, discName(song), sound);
    if (!bitmap) return null;
    const disc = { bitmap, field };
    remember(key, disc);
    return disc;
  })()
    .catch(() => null)
    .finally(() => running.delete(key));
  running.set(key, job);
  return job;
}

/** 顺便量一次有多响，存下来；量过的不再量 */
async function weigh(songId: string, audio: AudioBuffer): Promise<void> {
  const target = loudnessOfSong(songId) === null ? getWorker() : null;
  const count = Math.min(2, audio.numberOfChannels);
  if (!target || !(count > 0)) return;
  const channels = Array.from({ length: count }, (_, i) => audio.getChannelData(i).slice());
  const reply = await ask(
    target,
    { channels, rate: audio.sampleRate },
    channels.map(({ buffer }) => buffer)
  );
  if (reply && "heard" in reply && reply.heard !== null) rememberLoudness(songId, reply.heard);
}

let listening: Promise<unknown> = Promise.resolve();

/**
 * 听一遍这首歌的响度。只读本机已有的音频，不为它联网；排队一首一首来。
 * 返回 true 表示拿到了新的响度，可以重刻一次。
 */
export function listenForDisc(songId: string): Promise<boolean> {
  if (loudness.has(songId) || typeof OfflineAudioContext === "undefined") {
    return Promise.resolve(false);
  }
  const job = listening.then(async () => {
    if (loudness.has(songId)) return false;
    let found: Uint8Array | null = null;
    let groove: GrooveResult = "missing";
    try {
      const stored = (await getStoredMusic(songId)) ?? (await getOfflineAudio(songId));
      const data = stored?.fileData;
      if (data) groove = "unreadable";
      if (data && data.byteLength <= MAX_AUDIO_BYTES) {
        const isFine =
          loudnessOfSong(songId) === null && stored.duration <= LONGEST_TO_WEIGH_FINELY;
        const rate = isFine ? WEIGH_RATE : DECODE_RATE;
        // 解码会拿走这块内存，所以给它一份副本
        const audio = await new OfflineAudioContext(1, 1, rate).decodeAudioData(data.slice(0));
        const samples = audio.getChannelData(0);
        found = loudnessOf(samples);
        if (samples.length > 0) groove = grooveOf(samples, rate);
        await weigh(songId, audio);
      }
    } catch {
      // 浏览器解不开的格式（如 DSD）：保持平滑的线
    }
    loudness.set(songId, found);
    grooves.set(songId, groove);
    if (loudness.size > MAX_LOUDNESS) {
      const oldest = loudness.keys().next().value!;
      loudness.delete(oldest);
      grooves.delete(oldest);
    }
    return found !== null;
  });
  listening = job.catch(() => undefined);
  return job;
}

/** 听过的响度（0 到 255）；没听过或本机没有音频是 null */
export const peekLoudness = (songId: string): Uint8Array | null => loudness.get(songId) ?? null;

/** 拉直的线；还没听过是 undefined */
export const peekGroove = (songId: string): GrooveResult | undefined => grooves.get(songId);

/** 眼前那张大唱片的尺寸，换歌前按它提前刻好；全屏歌词盖在播放页上时，以后来的为准 */
const stages = new Map<symbol, DiscSize>();
export function registerStageDisc(size: DiscSize): () => void {
  const token = Symbol("stage-disc");
  stages.set(token, size);
  return () => stages.delete(token);
}
export async function warmStageDisc(song: DiscSong | null | undefined): Promise<void> {
  const size = [...stages.values()].at(-1);
  if (size && song) await engraveDisc(song, size);
}
