const RETRY_MS = 80;
/** 面板第一次打开要先下载，最多等这么久 */
const GIVE_UP_MS = 4000;
const SHOWN_MS = 2400;

/** 先按读屏的名字找，再按写在界面上的字找 */
export function findSetting(root: ParentNode, label: string): HTMLElement | null {
  const named = [...root.querySelectorAll<HTMLElement>("[aria-label]")].find(
    (element) => element.getAttribute("aria-label") === label
  );
  if (named) return named;
  return (
    [...root.querySelectorAll<HTMLElement>("h3, b, button, label > span")].find(
      (element) => element.textContent?.trim() === label
    ) ?? null
  );
}

let running: ReturnType<typeof setTimeout> | undefined;

/** 等那张纸出来，滚到要找的那一项，标一下，焦点也过去 */
export function revealSetting(
  sheetTitle: string | null,
  label: string,
  /** 那一页自己还在滚动时先等着，免得两边抢 */
  isReady: () => boolean = () => true
): void {
  clearTimeout(running);
  const startedAt = Date.now();
  const look = () => {
    const root = sheetTitle
      ? document.querySelector(`[role="dialog"][aria-label="${sheetTitle}"]`)
      : document;
    const found = isReady() && root && findSetting(root, label);
    if (!found) {
      if (Date.now() - startedAt < GIVE_UP_MS) running = setTimeout(look, RETRY_MS);
      return;
    }
    const row = found.closest<HTMLElement>("[data-setting]") ?? found;
    row.scrollIntoView?.({ block: "center" });
    row.dataset.found = "";
    setTimeout(() => delete row.dataset.found, SHOWN_MS);
    const control = "button:not(:disabled), input:not(:disabled), select:not(:disabled)";
    const target = row.matches(control) ? row : row.querySelector<HTMLElement>(control);
    target?.focus({ preventScroll: true });
  };
  look();
}
