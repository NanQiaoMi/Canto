/**
 * 曲库里能用 Esc 先收起的几层，都带 data-library-layer；播放条上的小弹层也算。
 * 切走的分类只是藏起来（hidden），里面开着的层不能再拦 Esc。
 */
export const isTuckedAway = (element: Element | null): boolean =>
  Boolean(element?.parentElement?.closest("[hidden]"));

export const hasLibraryLayer = (): boolean =>
  [...document.querySelectorAll("[data-library-layer], [data-widget-popover]")].some(
    (layer) => !isTuckedAway(layer)
  );

/** 上面还开着菜单、面板或歌单架：按键先归它们管 */
export const isLibraryCovered = (): boolean =>
  document.querySelector('[aria-modal="true"], [data-playlist-tray], [role="menu"]') !== null;
