/** 读出这个链接实际有多长（秒）；读不出来返回 0。只取文件开头，不下载整首。 */
export function readDuration(url: string, signal: AbortSignal): Promise<number> {
  return new Promise((resolve) => {
    const audio = new Audio();
    const finish = (seconds: number) => {
      signal.removeEventListener("abort", onAbort);
      audio.onloadedmetadata = null;
      audio.onerror = null;
      audio.removeAttribute("src");
      audio.load();
      resolve(Number.isFinite(seconds) ? seconds : 0);
    };
    const onAbort = () => finish(0);
    if (signal.aborted) return resolve(0);
    signal.addEventListener("abort", onAbort, { once: true });
    audio.preload = "metadata";
    audio.muted = true;
    audio.onloadedmetadata = () => finish(audio.duration);
    audio.onerror = () => finish(0);
    audio.src = `/api/audio/proxy?url=${encodeURIComponent(url)}`;
  });
}
