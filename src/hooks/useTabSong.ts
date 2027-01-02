import { useEffect } from "react";
import { formatArtist } from "@/lib/library/artistName";
import { usePathname } from "next/navigation";
import { engraveDisc, type DiscSong } from "@/services/discEngraver";
import { usePlayerStore } from "@/store/playerStore";

const SIZE = 64;
/** 图标只有十几像素大，线要粗得多才看得出是唱片 */
const GAP = 5;
/** 等换歌的动画走完再刻 */
const ICON_AFTER_MS = 1500;

const iconLinks = () => [...document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')];

async function drawIcon(song: DiscSong): Promise<string | null> {
  const disc = await engraveDisc(song, { size: SIZE, gap: GAP });
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = disc && canvas.getContext("2d");
  if (!disc || !context) return null;
  context.fillStyle = `rgb(${disc.field.join(" ")})`;
  context.arc(SIZE / 2, SIZE / 2, SIZE / 2, 0, Math.PI * 2);
  context.fill();
  context.drawImage(disc.bitmap, 0, 0, SIZE, SIZE);
  return canvas.toDataURL("image/png");
}

/** 浏览器标签页跟着当前的歌：标题是歌名，图标是它的唱片。没有歌时是原来的样子。 */
export function useTabSong() {
  // 换页时框架会重写图标，所以路径变了也要再设一次
  const pathname = usePathname();
  const id = usePlayerStore((state) => state.currentSong?.id);
  const title = usePlayerStore((state) => state.currentSong?.title);
  const artist = usePlayerStore((state) => state.currentSong?.artist);
  const cover = usePlayerStore((state) => state.currentSong?.cover);

  useEffect(() => {
    if (!title) return;
    const text = artist ? `${title}，${formatArtist(artist)}` : title;
    let original = document.title;
    const apply = () => {
      if (document.title === text) return;
      original = document.title;
      document.title = text;
    };
    apply();
    // 框架会在首屏和换页之后再写一次自己的标题
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      document.title = original;
    };
  }, [title, artist]);

  useEffect(() => {
    if (!id) return;
    let restore: (() => void) | undefined;
    let isGone = false;
    const timer = setTimeout(async () => {
      const icon = await drawIcon({ id, cover, title, artist });
      if (!icon || isGone) return;
      const originals = iconLinks().map((link) => ({ link, href: link.href, type: link.type }));
      originals.forEach(({ link }) => {
        link.type = "image/png";
        link.href = icon;
      });
      restore = () =>
        originals.forEach(({ link, href, type }) => {
          link.type = type;
          link.href = href;
        });
    }, ICON_AFTER_MS);
    return () => {
      isGone = true;
      clearTimeout(timer);
      restore?.();
    };
  }, [id, cover, title, artist, pathname]);
}
