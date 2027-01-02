import { useEffect, useState } from "react";

/** 浏览器自己读出这个文件有多长；读不出来（APE 这类格式）就是 null，不拿别的数顶替 */
export function useFileSeconds(file: File | undefined): number | null {
  const [found, setFound] = useState<{ file: File; seconds: number } | null>(null);
  useEffect(() => {
    if (!file) return;
    const audio = new Audio();
    const url = URL.createObjectURL(file);
    audio.preload = "metadata";
    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration)) setFound({ file, seconds: audio.duration });
    };
    audio.src = url;
    return () => {
      audio.onloadedmetadata = null;
      audio.removeAttribute("src");
      URL.revokeObjectURL(url);
    };
  }, [file]);
  return found && found.file === file ? found.seconds : null;
}
