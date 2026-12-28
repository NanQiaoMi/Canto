/** 读不到时长时的兜底值（秒）。 */
export const FALLBACK_DURATION_SECONDS = 180;

const METADATA_TIMEOUT_MS = 3000;
/** 解码会把整首歌展开到内存里，太大的文件不走这条路。 */
const MAX_DECODE_BYTES = 80 * 1024 * 1024;

function isUsableDuration(duration: number): boolean {
  return Number.isFinite(duration) && duration > 0;
}

async function decodeDuration(file: File): Promise<number | null> {
  if (typeof OfflineAudioContext === "undefined" || file.size > MAX_DECODE_BYTES) return null;
  try {
    const context = new OfflineAudioContext(1, 1, 8000);
    const { duration } = await context.decodeAudioData(await file.arrayBuffer());
    return isUsableDuration(duration) ? duration : null;
  } catch {
    return null;
  }
}

/** 返回 null 表示超时没读到；文件损坏或格式不支持时抛错。 */
function probeDuration(file: File): Promise<number | null> {
  return new Promise((resolve, reject) => {
    const audio = new Audio();
    const url = URL.createObjectURL(file);
    let settled = false;

    const settle = (finish: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      finish();
    };

    const timer = setTimeout(() => settle(() => resolve(null)), METADATA_TIMEOUT_MS);

    audio.addEventListener("loadedmetadata", () => {
      const duration = isUsableDuration(audio.duration)
        ? audio.duration
        : FALLBACK_DURATION_SECONDS;
      settle(() => resolve(duration));
    });
    audio.addEventListener("error", () => {
      settle(() => reject(new Error("音频文件损坏或格式不受支持")));
    });

    audio.src = url;
  });
}

/**
 * 读取本地音频文件的时长（秒）。
 *
 * 页面在后台时浏览器会推迟 <audio> 加载，loadedmetadata 迟迟不来：批量导入中途切走标签页，
 * 每首都会等到超时并被错记成 180 秒。所以后台时直接解码，超时后也先解码再用兜底值。
 */
export async function readAudioDuration(file: File): Promise<number> {
  if (document.visibilityState === "hidden") {
    const decoded = await decodeDuration(file);
    if (decoded !== null) return decoded;
  }
  return (await probeDuration(file)) ?? (await decodeDuration(file)) ?? FALLBACK_DURATION_SECONDS;
}
