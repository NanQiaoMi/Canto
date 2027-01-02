import { describe, expect, it } from "vitest";
import { DEFAULT_SHORTCUTS } from "@/store/keyboardShortcuts/defaults";
import { capsOf, KEY_ROWS, usesByKey } from "./keyboardLayout";

describe("快捷键面板上的键盘", () => {
  it("每排一样宽", () => {
    for (const row of KEY_ROWS) {
      expect(row.reduce((sum, { width }) => sum + width, 0)).toBeCloseTo(15);
    }
  });

  it("默认的快捷键都能在键盘上找到", () => {
    const ids = new Set(KEY_ROWS.flat().map(({ id }) => id));
    for (const { keys } of DEFAULT_SHORTCUTS) {
      for (const spec of keys) for (const key of capsOf(spec)) expect(ids).toContain(key);
    }
  });

  it("小写字母和按住 Shift 打的符号，落在同一个键上", () => {
    expect(capsOf("Ctrl+Shift+l")).toEqual(["Ctrl", "Shift", "L"]);
    expect(capsOf("Shift+?")).toEqual(["Shift", "/"]);
    expect(capsOf("")).toEqual([]);
  });

  it("一个键上有几条，单独按的在前", () => {
    const uses = usesByKey({ lyrics: ["Ctrl+F"], full: ["F"], none: [] });
    expect(uses.get("F")?.map(({ id }) => id)).toEqual(["full", "lyrics"]);
    expect(uses.size).toBe(1);
  });
});
