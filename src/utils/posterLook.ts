import {
  POSTER_RESOLUTION_PRESETS,
  POSTER_TEMPLATE_META,
  START_POSTER_CONFIG,
  type PosterConfig,
} from "./posterWorkshop";

const KEY = "canto_poster_look";

export interface PosterLook {
  config: PosterConfig;
  resolution: number;
}

/** 只能从这几样里选的，存坏了就用默认的 */
const CHOICES: Partial<Record<keyof PosterConfig, readonly unknown[]>> = {
  template: POSTER_TEMPLATE_META.map(({ id }) => id),
  lyricAlignment: ["left", "center", "right"],
  lyricFont: ["sans", "serif", "mono", "cursive"],
  textEffect: ["none", "shadow", "glow", "neon", "stroke"],
};

function isUsable(key: keyof PosterConfig, value: unknown): boolean {
  if (typeof value !== typeof START_POSTER_CONFIG[key]) return false;
  if (key === "aspectRatio" && !(Number(value) > 0)) return false;
  return CHOICES[key]?.includes(value) ?? true;
}

/** 上次把海报调成了什么样。认不出的那几项用默认的，别的照旧 */
export function readPosterLook(): PosterLook {
  const start: PosterLook = { config: START_POSTER_CONFIG, resolution: 2 };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as {
      config?: Record<string, unknown>;
      resolution?: unknown;
    } | null;
    if (!saved || typeof saved !== "object") return start;
    const { config = {}, resolution } = saved;
    const keys = Object.keys(START_POSTER_CONFIG) as (keyof PosterConfig)[];
    const kept = keys.filter((key) => isUsable(key, config[key]));
    return {
      config: { ...start.config, ...Object.fromEntries(kept.map((key) => [key, config[key]])) },
      resolution:
        POSTER_RESOLUTION_PRESETS.find(({ pixelRatio }) => pixelRatio === resolution)?.pixelRatio ??
        start.resolution,
    };
  } catch {
    return start;
  }
}

export function savePosterLook(look: PosterLook): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(look));
  } catch {
    // 记不下来不影响这次做海报
  }
}
