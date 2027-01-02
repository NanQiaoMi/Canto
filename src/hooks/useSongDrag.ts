import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import type { Song } from "@/types/song";

/** 和「接着放」一样：走这么远才算拖，不到就还是点击 */
const DRAG_PX = 8;

/** 指着的那张歌单；放手时由 PlaylistTray 接住 */
export const DROP_ON_PLAYLIST = "canto:drop-on-playlist";

export const playlistUnder = (x: number, y: number): HTMLElement | null =>
  document
    .elementFromPoint(x, y)
    ?.closest<HTMLElement>("[data-playlist-tray] [data-playlist-id]") ?? null;

/** 放手后浏览器还会补一次点击，不能让它变成播放 */
function swallowClick() {
  const swallow = (click: MouseEvent) => {
    click.preventDefault();
    click.stopPropagation();
  };
  window.addEventListener("click", swallow, { capture: true, once: true });
  setTimeout(() => window.removeEventListener("click", swallow, true), 0);
}

/**
 * 用鼠标从歌曲行里拿起歌，拖到别处放下。只管拿起、跟着走和放手。
 * 手指不接管：在长清单里按住是滚动和歌曲菜单，手机上用菜单里的「加进歌单」。
 */
export function useSongDrag(songsAt: (songId: string) => Song[]) {
  const [songs, setSongs] = useState<Song[] | null>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const pointRef = useRef({ x: 0, y: 0 });
  const stopRef = useRef<() => void>(() => undefined);
  const latest = useRef(songsAt);
  useEffect(() => {
    latest.current = songsAt;
  });

  const place = () => {
    const { x, y } = pointRef.current;
    if (ghostRef.current) ghostRef.current.style.transform = `translate(${x + 12}px, ${y + 12}px)`;
  };
  // 刚拿起来那一下，影子还没画出来
  useEffect(() => {
    if (songs) place();
  }, [songs]);

  const cancel = useCallback(() => stopRef.current(), []);
  useEffect(() => () => stopRef.current(), []);

  const onPointerDown = useCallback((event: PointerEvent) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    const row = (event.target as Element).closest<HTMLElement>("[data-library-song-id]");
    if (!row) return;
    const { clientX: startX, clientY: startY } = event;
    let isDragging = false;

    const handleMove = (move: globalThis.PointerEvent) => {
      pointRef.current = { x: move.clientX, y: move.clientY };
      if (isDragging) {
        place();
        return;
      }
      if (Math.hypot(move.clientX - startX, move.clientY - startY) < DRAG_PX) return;
      const taken = latest.current(row.dataset.librarySongId ?? "");
      if (taken.length === 0) return stop();
      isDragging = true;
      setSongs(taken);
    };
    const handleUp = (up: globalThis.PointerEvent) => {
      if (isDragging) {
        swallowClick();
        const target = playlistUnder(up.clientX, up.clientY);
        if (target) {
          // 放在「新建」上还要起名字，这时不能收起来
          const isTaken = !target.dispatchEvent(
            new CustomEvent(DROP_ON_PLAYLIST, { bubbles: true, cancelable: true })
          );
          if (isTaken) {
            unlisten();
            if (ghostRef.current) ghostRef.current.style.display = "none";
            stopRef.current = () => {
              stopRef.current = () => undefined;
              setSongs(null);
            };
            return;
          }
        }
      }
      stop();
    };
    const handleKeyDown = (key: KeyboardEvent) => {
      if (key.key !== "Escape" || !isDragging) return;
      key.preventDefault();
      // 曲库也在 window 上听 Esc：这一下只取消拖动，不能连它一起关
      key.stopImmediatePropagation();
      stop();
      window.addEventListener("pointerup", swallowClick, { once: true });
    };
    const unlisten = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("blur", stop);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
    function stop() {
      unlisten();
      stopRef.current = () => undefined;
      setSongs(null);
    }
    stopRef.current();
    stopRef.current = stop;
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("blur", stop);
    window.addEventListener("keydown", handleKeyDown, true);
  }, []);

  return {
    songs,
    ghostRef,
    cancel,
    // 封面是图片，浏览器自带的拖图片会抢走这个动作
    rowsProps: { onPointerDown, onDragStart: (event: React.DragEvent) => event.preventDefault() },
  };
}
