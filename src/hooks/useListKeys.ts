import { useEffect } from "react";
import { playbackCommands } from "@/domain/playback/playbackCommands";

const ROW = "[data-list-row]";

/** 一行里按回车会播放的那个：标了 data-row-main 的，否则就是整行或行里第一个按钮 */
const mainOf = (row: HTMLElement) =>
  row.querySelector<HTMLElement>("[data-row-main]") ??
  (row.matches("button") ? row : row.querySelector<HTMLElement>("button"));

/** 上下键只在同一层里走：面板里的不会跑到后面的页面上 */
const layerOf = (element: Element): Element =>
  element.closest('[role="dialog"], [data-library-layer], [data-list]') ?? document.body;

const rowsIn = (layer: Element) => [...layer.querySelectorAll<HTMLElement>(ROW)];

function goTo(row: HTMLElement) {
  const main = mainOf(row);
  if (!main) return;
  main.focus({ preventScroll: true });
  row.scrollIntoView?.({ block: "nearest" });
}

/** 刚走进列表：先到正在放的那行，没有就到看得见的第一行 */
function firstRow(rows: HTMLElement[]): HTMLElement | undefined {
  const isShown = (row: HTMLElement) => {
    const box = (row.closest("[data-virtual-list]") ?? row.parentElement)?.getBoundingClientRect();
    return !box || row.getBoundingClientRect().top >= box.top - 1;
  };
  return (
    rows.find((row) => row.getAttribute("aria-current") === "true" && isShown(row)) ??
    rows.find(isShown) ??
    rows[0]
  );
}

const isTextField = (target: Element) =>
  target.matches('input:not([type]), input[type="text"], input[type="search"]');

/** 处理了就返回 true */
export function handleListKey(event: KeyboardEvent, spaceTogglesPlayback: boolean): boolean {
  const target = event.target;
  if (!(target instanceof HTMLElement) || event.isComposing) return false;
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return false;
  const row = target.closest<HTMLElement>(ROW);

  if (event.key === " ") {
    if (!spaceTogglesPlayback || !row || mainOf(row) !== target) return false;
    if (!event.repeat) playbackCommands.togglePlayback();
    return true;
  }

  const isVertical = event.key === "ArrowDown" || event.key === "ArrowUp";
  const isSideways = event.key === "ArrowLeft" || event.key === "ArrowRight";
  if (!isVertical && !isSideways) return false;
  const direction = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : -1;

  if (!row) {
    // 从搜索框往下走进结果；刚打开的面板焦点在纸上，上下键也直接进列表
    const canEnter = isTextField(target)
      ? event.key === "ArrowDown"
      : target.matches('[role="dialog"]');
    if (!isVertical || !canEnter) return false;
    const first = firstRow(rowsIn(layerOf(target)));
    if (!first) return false;
    goTo(first);
    return true;
  }

  // 行里的输入框和滑块自己要用方向键
  if (target.matches("input, textarea, select")) return false;
  const wall = row.closest<HTMLElement>("[data-list-wall]");
  if (isSideways && !wall) return false;
  const columns = wall ? Number(getComputedStyle(wall).getPropertyValue("--columns")) || 1 : 1;
  const rows = rowsIn(layerOf(row));
  const next = rows[rows.indexOf(row) + direction * (isVertical ? columns : 1)];
  // 到头了就停住，不能漏给音量
  if (next) goTo(next);
  return true;
}

/**
 * 歌曲列表的键盘操作，全站一套：上下选，回车播放（按钮自带），空格仍是播放暂停。
 * 主页面的空格由 useKeyboardShortcuts 管（用户可改键），曲库页没有那套，要传 true。
 */
export function useListKeys(spaceTogglesPlayback = false) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!handleListKey(event, spaceTogglesPlayback)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    // 捕获阶段先接手：列表里的上下键不再同时调音量
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [spaceTogglesPlayback]);
}
