import { isDetectedBPM, isLowConfidenceBPM, type BPMInfo } from "@/lib/audio/bpmInfo";
import type { EmotionCoordinate, EmotionPoint, EmotionSource } from "@/types/emotion";
import type { Song } from "@/types/song";

export const EMOTION_LOCAL_ESTIMATE_NOTICE = "位置是按节拍、调式和歌词估的，设置好 AI 可以更准";

export interface LocalEmotionEstimateOptions {
  /** PR-14 real BPM detection result; records without `detector` are ignored. */
  bpmInfo?: BPMInfo;
  /** Optional normalized PCM loudness in [0, 1] (0.5 = neutral). */
  loudness?: number;
}

const POSITIVE_ZH = [
  "阳光",
  "晴天",
  "晴朗",
  "快乐",
  "开心",
  "欢快",
  "幸福",
  "甜蜜",
  "微笑",
  "希望",
  "温暖",
  "浪漫",
  "绽放",
  "飞翔",
  "梦想",
  "奇迹",
  "热爱",
  "拥抱",
  "璀璨",
  "欢喜",
  "明亮",
  "告白",
  "恋爱",
  "彩虹",
  "盛夏",
  "春天",
  "晨光",
  "美好",
  "欢笑",
  "喜悦",
];

const NEGATIVE_ZH = [
  "悲伤",
  "难过",
  "眼泪",
  "流泪",
  "哭泣",
  "心碎",
  "孤独",
  "寂寞",
  "忧郁",
  "阴暗",
  "痛苦",
  "绝望",
  "遗憾",
  "离开",
  "告别",
  "分手",
  "失落",
  "思念",
  "忧伤",
  "冰冷",
  "寒冬",
  "黑暗",
  "荒凉",
  "破碎",
  "消逝",
  "叹息",
  "雨夜",
  "迷茫",
  "伤心",
  "泪",
  "哀伤",
  "凄凉",
  "孤单",
  "痛",
  "错过",
];

const HIGH_ENERGY_ZH = [
  "燃烧",
  "狂欢",
  "奔跑",
  "冲刺",
  "摇滚",
  "电音",
  "舞曲",
  "节奏",
  "狂热",
  "呐喊",
  "爆发",
  "烈火",
  "闪电",
  "狂野",
  "跃动",
  "沸腾",
  "激情",
  "力量",
  "战斗",
  "轰鸣",
  "加速",
  "震撼",
  "热烈",
  "节拍",
  "蹦迪",
  "说唱",
  "嘻哈",
  "燃",
];

const LOW_ENERGY_ZH = [
  "安静",
  "平静",
  "宁静",
  "轻柔",
  "温柔",
  "晚安",
  "催眠",
  "摇篮曲",
  "午夜",
  "深夜",
  "细雨",
  "微风",
  "舒缓",
  "冥想",
  "纯音乐",
  "钢琴",
  "民谣",
  "抒情",
  "缓慢",
  "静谧",
  "轻声",
  "沉睡",
  "梦境",
  "漫步",
  "慵懒",
  "蓝调",
  "爵士",
  "月光",
  "微光",
  "轻音乐",
];

const POSITIVE_EN = new Set([
  "happy",
  "joy",
  "joyful",
  "sunny",
  "sunshine",
  "bright",
  "smile",
  "love",
  "sweet",
  "warm",
  "hope",
  "dream",
  "magic",
  "wonderful",
  "paradise",
  "celebrate",
  "cheer",
  "delight",
  "summer",
  "glow",
  "shine",
  "bliss",
  "alive",
  "euphoria",
  "good",
  "golden",
  "rainbow",
  "laugh",
  "upbeat",
  "free",
  "light",
  "kiss",
  "bloom",
]);

const NEGATIVE_EN = new Set([
  "sad",
  "sorrow",
  "tear",
  "tears",
  "cry",
  "crying",
  "heartbreak",
  "broken",
  "lonely",
  "alone",
  "melancholy",
  "gloomy",
  "dark",
  "pain",
  "hurt",
  "despair",
  "regret",
  "goodbye",
  "farewell",
  "lost",
  "miss",
  "cold",
  "winter",
  "shadow",
  "empty",
  "silence",
  "blue",
  "grief",
  "mourn",
  "fade",
  "ache",
  "rain",
  "bleed",
  "hollow",
  "fallen",
]);

const HIGH_ENERGY_EN = new Set([
  "rock",
  "metal",
  "punk",
  "edm",
  "electro",
  "electronic",
  "dance",
  "club",
  "rave",
  "fire",
  "burn",
  "run",
  "rush",
  "wild",
  "loud",
  "scream",
  "shout",
  "power",
  "fight",
  "thunder",
  "lightning",
  "fast",
  "hype",
  "pump",
  "beat",
  "bass",
  "party",
  "riot",
  "storm",
  "fierce",
  "intense",
  "energetic",
  "upbeat",
  "disco",
  "funk",
  "hiphop",
  "rap",
  "trap",
  "techno",
  "house",
]);

const LOW_ENERGY_EN = new Set([
  "calm",
  "peaceful",
  "quiet",
  "gentle",
  "soft",
  "lullaby",
  "sleep",
  "midnight",
  "breeze",
  "slow",
  "ambient",
  "acoustic",
  "folk",
  "ballad",
  "piano",
  "chill",
  "lofi",
  "lounge",
  "jazz",
  "blues",
  "meditate",
  "meditation",
  "serene",
  "still",
  "whisper",
  "drift",
  "tranquil",
  "mellow",
  "cozy",
  "soothing",
  "classical",
  "nocturne",
  "interlude",
]);

const GENRE_HINTS: ReadonlyArray<{ pattern: RegExp; valence: number; energy: number }> = [
  { pattern: /\b(metal|hardcore|punk|thrash)\b|金属|朋克/i, valence: -0.18, energy: 0.58 },
  {
    pattern: /\b(edm|electro|electronic|techno|house|trance|dubstep|club|dance|disco)\b|电音|舞曲/i,
    valence: 0.2,
    energy: 0.55,
  },
  { pattern: /\b(rock|alternative|grunge)\b|摇滚/i, valence: 0.05, energy: 0.45 },
  { pattern: /\b(hip[- ]?hop|rap|trap|funk)\b|说唱|嘻哈/i, valence: 0.08, energy: 0.35 },
  { pattern: /\b(pop|synthpop|j-?pop|k-?pop|c-?pop)\b|流行/i, valence: 0.16, energy: 0.14 },
  {
    pattern: /\b(ambient|new age|meditation|lofi|lo-fi|chill|downtempo)\b|纯音乐|轻音乐|冥想/i,
    valence: 0.06,
    energy: -0.45,
  },
  {
    pattern: /\b(classical|piano|orchestral|instrumental)\b|古典|钢琴/i,
    valence: 0.05,
    energy: -0.32,
  },
  {
    pattern: /\b(folk|acoustic|ballad|singer-songwriter)\b|民谣|抒情/i,
    valence: -0.05,
    energy: -0.28,
  },
  { pattern: /\b(blues|soul)\b|蓝调|灵魂/i, valence: -0.16, energy: -0.18 },
  { pattern: /\b(jazz|bossa|lounge)\b|爵士/i, valence: 0.12, energy: -0.2 },
  { pattern: /\b(r&b|rnb)\b/i, valence: 0.05, energy: -0.08 },
];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function stripLrcTimestamps(lyrics: string): string {
  return lyrics.replace(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]/g, " ");
}

function countLexiconHits(text: string): {
  pos: number;
  neg: number;
  high: number;
  low: number;
} {
  if (!text) return { pos: 0, neg: 0, high: 0, low: 0 };
  const lower = text.toLowerCase();
  let pos = 0;
  let neg = 0;
  let high = 0;
  let low = 0;

  for (const kw of POSITIVE_ZH) {
    if (text.includes(kw)) pos += 1;
  }
  for (const kw of NEGATIVE_ZH) {
    if (text.includes(kw)) neg += 1;
  }
  for (const kw of HIGH_ENERGY_ZH) {
    if (text.includes(kw)) high += 1;
  }
  for (const kw of LOW_ENERGY_ZH) {
    if (text.includes(kw)) low += 1;
  }

  const words = lower.match(/[a-z]+/g) ?? [];
  for (const word of words) {
    if (POSITIVE_EN.has(word)) pos += 1;
    if (NEGATIVE_EN.has(word)) neg += 1;
    if (HIGH_ENERGY_EN.has(word)) high += 1;
    if (LOW_ENERGY_EN.has(word)) low += 1;
  }

  return { pos, neg, high, low };
}

function detectModeHint(
  rawKey: string | undefined,
  fallbackText: string
): "major" | "minor" | null {
  const keyText = (rawKey ?? "").trim();
  if (keyText) {
    if (/minor|小调|\b[a-g][#b]?m\b/i.test(keyText) && !/maj/i.test(keyText)) return "minor";
    if (/major|大调|\bmaj\b|\b[a-g][#b]?\b/i.test(keyText)) return "major";
  }
  if (/小调|\bminor\b|\b[a-g][#b]?\s*minor\b/i.test(fallbackText)) return "minor";
  if (/大调|\bmajor\b|\b[a-g][#b]?\s*major\b/i.test(fallbackText)) return "major";
  return null;
}

function resolveTrustedBPM(song: Song, bpmInfo?: BPMInfo): { bpm: number; weight: number } | null {
  if (isDetectedBPM(bpmInfo) && bpmInfo.bpm >= 40 && bpmInfo.bpm <= 240) {
    const weight = isLowConfidenceBPM(bpmInfo) ? 0.45 : 1.0;
    return { bpm: bpmInfo.bpm, weight };
  }
  if (
    typeof song.bpm === "number" &&
    Number.isFinite(song.bpm) &&
    song.bpm >= 40 &&
    song.bpm <= 240
  ) {
    return { bpm: song.bpm, weight: 0.75 };
  }
  return null;
}

function describeLocalEstimate(x: number, y: number): string {
  if (x >= 0 && y >= 0) return "高能明亮 · 本地估算";
  if (x < 0 && y >= 0) return "张力阴郁 · 本地估算";
  if (x < 0 && y < 0) return "平静低沉 · 本地估算";
  return "舒缓明亮 · 本地估算";
}

/** 按节奏、曲风和歌词估一首歌多带劲，0 到 1；这些都没有就是 null，不凑数 */
export function estimateEnergy(song: Song, bpmInfo?: BPMInfo): number | null {
  const words = `${song.title ?? ""} ${song.album ?? ""} ${song.genre ?? ""} ${song.lyrics ?? ""}`;
  const hits = countLexiconHits(words);
  const hasClue =
    resolveTrustedBPM(song, bpmInfo) !== null ||
    GENRE_HINTS.some(({ pattern }) => pattern.test(`${song.genre ?? ""} ${song.album ?? ""}`)) ||
    hits.high !== hits.low;
  return hasClue ? (estimateSongEmotion(song, { bpmInfo }).y + 1) / 2 : null;
}

/**
 * Compute deterministic 2D emotion coordinates (x = valence, y = energy/arousal)
 * locally from BPM, optional loudness, musical key/mode, genre, title, album, and lyrics.
 */
export function estimateSongEmotion(
  song: Song,
  options?: LocalEmotionEstimateOptions
): EmotionCoordinate {
  let valence = 0;
  let energy = 0;
  let signalCount = 0;

  // 1. Trusted BPM -> energy (primary) + subtle valence lift
  const bpmSignal = resolveTrustedBPM(song, options?.bpmInfo);
  if (bpmSignal) {
    const bpmEnergy = clamp((bpmSignal.bpm - 108) / 62, -0.85, 0.85) * bpmSignal.weight;
    energy += bpmEnergy * 0.65;
    valence += bpmEnergy * 0.1;
    signalCount += 1;
  }

  // 2. Optional PCM loudness [0, 1] -> energy
  if (typeof options?.loudness === "number" && Number.isFinite(options.loudness)) {
    const normalizedLoudness = clamp(options.loudness, 0, 1);
    energy += (normalizedLoudness - 0.5) * 0.7;
    signalCount += 1;
  }

  // 3. Key / mode hints (major vs minor)
  const trustedKey = isDetectedBPM(options?.bpmInfo) ? options?.bpmInfo?.key : undefined;
  const metaHeader = `${song.title ?? ""} ${song.album ?? ""}`;
  const mode = detectModeHint(trustedKey ?? song.key, metaHeader);
  if (mode === "major") {
    valence += 0.24;
    energy += 0.06;
    signalCount += 1;
  } else if (mode === "minor") {
    valence -= 0.26;
    energy -= 0.06;
    signalCount += 1;
  }

  // 4. Genre hints
  const genreText = `${song.genre ?? ""} ${song.album ?? ""}`;
  for (const hint of GENRE_HINTS) {
    if (hint.pattern.test(genreText)) {
      valence += hint.valence;
      energy += hint.energy;
      signalCount += 1;
      break;
    }
  }

  // 5. Title / album / genre / lyrics sentiment & arousal lexicon
  const metaHits = countLexiconHits(`${song.title ?? ""} ${song.album ?? ""} ${song.genre ?? ""}`);
  const lyricHits = countLexiconHits(song.lyrics ? stripLrcTimestamps(song.lyrics) : "");

  const weightedPos = metaHits.pos * 1.8 + lyricHits.pos * 0.75;
  const weightedNeg = metaHits.neg * 1.8 + lyricHits.neg * 0.75;
  const weightedHigh = metaHits.high * 1.8 + lyricHits.high * 0.75;
  const weightedLow = metaHits.low * 1.8 + lyricHits.low * 0.75;

  const valenceRaw = weightedPos - weightedNeg;
  const energyRaw = weightedHigh - weightedLow;

  if (valenceRaw !== 0) {
    valence += Math.tanh(valenceRaw / 2.6) * 0.72;
    signalCount += 1;
  }
  if (energyRaw !== 0) {
    energy += Math.tanh(energyRaw / 2.6) * 0.62;
    signalCount += 1;
  }

  // 6. Deterministic seed: subtle spread when signals exist; reproducible non-zero fallback when minimal
  const seed = hashSeed(`${song.id}|${song.title ?? ""}|${song.artist ?? ""}`);
  const unitA = ((seed & 0xffff) / 0xffff) * 2 - 1;
  const unitB = (((seed >>> 16) & 0xffff) / 0xffff) * 2 - 1;

  if (signalCount === 0) {
    // Non-zero, modest radius around center so minimal-metadata songs stay reproducible and visible
    const angle = ((seed % 360) * Math.PI) / 180;
    const radius = 0.14 + (((seed >>> 8) % 100) / 100) * 0.22;
    valence = Math.cos(angle) * radius;
    energy = Math.sin(angle) * radius;
  } else {
    valence += unitA * 0.04;
    energy += unitB * 0.04;
  }

  const finalX = round3(clamp(valence, -0.96, 0.96));
  const finalY = round3(clamp(energy, -0.96, 0.96));

  return {
    x: finalX,
    y: finalY,
    description: describeLocalEstimate(finalX, finalY),
    source: "local",
  };
}

export function buildEmotionPointsFromSongs(
  songs: Song[],
  emotionMap: Record<string, EmotionCoordinate>,
  getBPMInfo?: (songId: string) => BPMInfo | undefined
): EmotionPoint[] {
  return songs
    .map((song) => {
      const saved = emotionMap[song.id];
      const coords = saved ?? estimateSongEmotion(song, { bpmInfo: getBPMInfo?.(song.id) });
      const source: EmotionSource | undefined = saved ? saved.source : "local";
      return {
        id: song.id,
        title: song.title || "Unknown Title",
        artist: song.artist || "Unknown Artist",
        cover: song.cover,
        tags: song.genre ? [song.genre] : undefined,
        x: coords.x,
        y: coords.y,
        description: coords.description,
        source,
        isTagged: true,
      };
    })
    .sort((a, b) => (b.source === "ai" ? 1 : 0) - (a.source === "ai" ? 1 : 0));
}

export function decollideEmotionCoordinate(
  songId: string,
  initialV: number,
  initialE: number,
  points: EmotionPoint[]
): { x: number; y: number } {
  let v = initialV;
  let e = initialE;
  const minDistance = 0.08;
  const idHash = songId.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0);
  let angle = (idHash % 360) * (Math.PI / 180);

  for (let iteration = 0; iteration < 20; iteration++) {
    const tooClose = points.some(
      (p) =>
        p.id !== songId && p.isTagged && Math.sqrt((p.x - v) ** 2 + (p.y - e) ** 2) < minDistance
    );
    if (!tooClose) break;
    v += Math.cos(angle) * 0.02;
    e += Math.sin(angle) * 0.02;
    angle += 2.4;
  }

  return {
    x: clamp(v, -1, 1),
    y: clamp(e, -1, 1),
  };
}

export function parseAIEmotionPayload(rawContent: string): {
  v: number;
  e: number;
  d: string;
} | null {
  const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return null;
  const result = JSON.parse(jsonMatch[0]) as {
    v?: number;
    valence?: number;
    e?: number;
    energy?: number;
    d?: string;
    description?: string;
  };
  let v = Number(result.v ?? result.valence ?? 0);
  let e = Number(result.e ?? result.energy ?? 0);
  if (Number.isNaN(v)) v = 0;
  if (Number.isNaN(e)) e = 0;
  const d = String(result.d ?? result.description ?? "AI 校准结果");
  return { v, e, d };
}

export function getEmotionSourceLabel(source?: EmotionSource): string {
  if (source === "ai") return "AI 看过";
  if (source === "manual") return "自己标的";
  return "估的";
}
