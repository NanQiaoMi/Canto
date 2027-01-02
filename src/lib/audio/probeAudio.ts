import { isClip, isPlaceholderUrl, totalBytesOf } from "./clipCheck";

const ONLY_CLIP = "给的只是一小段提示音或试听，不是整首歌";

/** 链接能给出来不等于能听：读两个字节看对方是不是真的在给整首歌。没问题返回 null。 */
export async function probeAudio(
  url: string,
  seconds: number,
  signal?: AbortSignal
): Promise<string | null> {
  if (isPlaceholderUrl(url)) return ONLY_CLIP;
  const timeout = AbortSignal.timeout(12_000);
  try {
    const response = await fetch(`/api/audio/proxy?url=${encodeURIComponent(url)}`, {
      headers: { Range: "bytes=1-2" },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    const type = response.headers.get("content-type") ?? "";
    await response.body?.cancel().catch(() => {});
    if (!response.ok) return `给了链接，但打不开（${response.status}）`;
    if (/text\/|json|image\//i.test(type)) return "给了链接，但不是音频";
    if (isClip(totalBytesOf(response), seconds)) return ONLY_CLIP;
    return null;
  } catch {
    return "给了链接，但打不开";
  }
}
