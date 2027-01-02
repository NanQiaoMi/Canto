/** 提示里能点的一个词，点了提示就收起 */
export interface ToastAction {
  label: string;
  run: () => void;
}

export type ToastKind = "playback" | "download" | "playlist" | "favorite";

export interface ParsedToastMessage {
  isPlayback: boolean;
  tag?: string;
  title: string;
  subtitle?: string;
}

function parsePlaybackMessage(raw: string): ParsedToastMessage {
  const clean = raw.replace(/^(正在播放|播放)[：:\s]*/, "").trim();

  const bookMatch = clean.match(/^《([^》]+)》(.*)$/);
  if (bookMatch) {
    const songTitle = bookMatch[1].trim();
    const rest = bookMatch[2].replace(/^[\s·•-]+/, "").trim();
    return {
      isPlayback: true,
      tag: "正在播放",
      title: songTitle,
      subtitle: rest || undefined,
    };
  }

  const splitMatch = clean.split(/[·•]/);
  if (splitMatch.length >= 2) {
    return {
      isPlayback: true,
      tag: "正在播放",
      title: splitMatch[0].trim(),
      subtitle: splitMatch.slice(1).join(" · ").trim() || undefined,
    };
  }

  return {
    isPlayback: true,
    tag: "正在播放",
    title: clean || raw,
  };
}

/**
 * 将 toast 文案解析为结构化展示信息。优先使用显式 `kind`；
 * 未传入时按纯中文关键词回退，不再依赖 emoji 前缀协议。
 */
export function parseToastMessage(rawMessage: string, kind?: ToastKind): ParsedToastMessage {
  if (!rawMessage) return { isPlayback: false, title: "" };

  const trimmed = rawMessage.trim();

  if (
    kind === "playback" ||
    trimmed.startsWith("正在播放") ||
    trimmed.startsWith("开始播放") ||
    trimmed.startsWith("播放《")
  ) {
    return parsePlaybackMessage(trimmed);
  }

  if (kind === "download" || trimmed.includes("下载") || trimmed.includes("离线")) {
    return {
      isPlayback: false,
      tag: "离线下载",
      title: trimmed,
    };
  }

  if (kind === "playlist" || trimmed.includes("本地歌单") || trimmed.includes("歌单编排")) {
    return {
      isPlayback: false,
      tag: "本地歌单",
      title: trimmed,
    };
  }

  if (kind === "favorite" || trimmed.includes("收藏") || trimmed.includes("喜欢")) {
    return {
      isPlayback: false,
      tag: "我的收藏",
      title: trimmed,
    };
  }

  return {
    isPlayback: false,
    title: trimmed,
  };
}
