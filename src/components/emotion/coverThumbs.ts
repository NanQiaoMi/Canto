import { currentCover } from "@/lib/media/demoCovers";
import { isMissingCover } from "@/utils/placeholderCover";

const SIDE = 128;
/** 多了就丢掉最早用的，几千首歌也不会一直占着内存 */
const KEEP = 600;
const AT_ONCE = 6;

/** 封面的小图，画在地图上用。没到时返回 null，到了会叫 onReady */
export function createCoverThumbs(onReady: () => void) {
  const thumbs = new Map<string, ImageBitmap | null>();
  const waiting: string[] = [];
  let loading = 0;
  let isAlive = true;

  const finish = (url: string, thumb: ImageBitmap | null) => {
    loading -= 1;
    if (!isAlive) return thumb?.close();
    thumbs.set(url, thumb);
    for (const [oldest, old] of thumbs) {
      if (thumbs.size <= KEEP) break;
      old?.close();
      thumbs.delete(oldest);
    }
    if (thumb) onReady();
    next();
  };

  const next = () => {
    while (loading < AT_ONCE && waiting.length > 0) {
      // 后来的先取：那是正在看的地方
      const url = waiting.pop()!;
      loading += 1;
      const image = new Image();
      image.referrerPolicy = "no-referrer";
      image.onload = () => {
        const { naturalWidth: width, naturalHeight: height } = image;
        const side = Math.min(width, height);
        createImageBitmap(image, (width - side) / 2, (height - side) / 2, side, side, {
          resizeWidth: SIDE,
          resizeHeight: SIDE,
          resizeQuality: "medium",
        }).then(
          (thumb) => finish(url, thumb),
          () => finish(url, null)
        );
      };
      image.onerror = () => finish(url, null);
      image.src = currentCover(url);
    }
  };

  return {
    get(url: string | undefined): ImageBitmap | null {
      if (!url || isMissingCover(url) || url === "/default-cover.svg") return null;
      const known = thumbs.get(url);
      if (known !== undefined) {
        // 刚用过的排到最后，先丢别的
        thumbs.delete(url);
        thumbs.set(url, known);
        return known;
      }
      thumbs.set(url, null);
      waiting.push(url);
      next();
      return null;
    },
    dispose() {
      isAlive = false;
      waiting.length = 0;
      thumbs.forEach((thumb) => thumb?.close());
      thumbs.clear();
    },
  };
}
