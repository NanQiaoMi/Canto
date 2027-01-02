/** 画在快捷键面板上的键盘，和「一条快捷键落在哪个键上」 */

export interface KeyCap {
  /** 与绑定串最后一段对应，字母一律大写 */
  id: string;
  label: string;
  /** 占几格，普通键是 1 */
  width: number;
}

const cap = (id: string, width = 1, label = id): KeyCap => ({ id, label, width });
const caps = (keys: string) => [...keys].map((key) => cap(key));

/** 每排都是 15 格 */
export const KEY_ROWS: readonly KeyCap[][] = [
  [cap("Escape", 1, "Esc"), ...caps("1234567890-="), cap("Backspace", 2, "退格")],
  [cap("Tab", 1.5), ...caps("QWERTYUIOP[]"), cap("\\", 1.5)],
  [cap("CapsLock", 1.8, "Caps"), ...caps("ASDFGHJKL;'"), cap("Enter", 2.2, "回车")],
  [cap("Shift", 2.3), ...caps("ZXCVBNM,./"), cap("ArrowUp", 1, "↑"), cap("Shift", 1.7)],
  [
    cap("Ctrl", 1.5),
    cap("Alt", 1.5),
    cap("Space", 7, "空格"),
    cap("Alt", 1),
    cap("Ctrl", 1),
    cap("ArrowLeft", 1, "←"),
    cap("ArrowDown", 1, "↓"),
    cap("ArrowRight", 1, "→"),
  ],
];

/** 按住 Shift 打出来的符号，落在原来那个键上 */
const SHIFTED: Record<string, string> = Object.fromEntries(
  [...'!@#$%^&*()_{}|:"<>?~'].map((char, index) => [char, [..."1234567890-[]\\;',./`"][index]])
);

/** 绑定串要按下哪几个键，最后一个是主键："Ctrl+Shift+L" → Ctrl、Shift、L */
export function capsOf(spec: string): string[] {
  const parts = spec
    .split("+")
    .map((part) => part.trim())
    .filter(Boolean);
  const main = parts.pop();
  if (!main) return [];
  const key = main.length === 1 ? main.toUpperCase() : main;
  return [...parts, SHIFTED[key] ?? key];
}

export interface KeyUse {
  id: string;
  spec: string;
}

/** 每个键上有哪些快捷键，单独按的排在前面 */
export function usesByKey(bindings: Record<string, string[]>): Map<string, KeyUse[]> {
  const uses = new Map<string, KeyUse[]>();
  for (const [id, specs] of Object.entries(bindings)) {
    for (const spec of specs) {
      const main = capsOf(spec).at(-1);
      if (main) uses.set(main, [...(uses.get(main) ?? []), { id, spec }]);
    }
  }
  for (const list of uses.values()) {
    list.sort((a, b) => capsOf(a.spec).length - capsOf(b.spec).length);
  }
  return uses;
}
