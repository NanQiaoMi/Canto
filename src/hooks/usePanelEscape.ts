import { useEffect } from "react";
import { dismissTopPanel } from "@/store/actions/panelActions";

/**
 * Esc 每次只关闭最上层的一个面板。
 *
 * 用捕获阶段监听并在处理后截断，避免同一次按键又被下层面板或全局快捷键（返回首页）消费。
 */
export function usePanelEscape(): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // 输入法选词时的 Esc 只取消候选，不关面板
      if (event.key !== "Escape" || event.isComposing) return;
      if (!dismissTopPanel()) return;

      event.preventDefault();
      event.stopImmediatePropagation();
      // 退场动画期间输入框仍在 DOM 里，先失焦，快捷键才能立即恢复
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, []);
}
