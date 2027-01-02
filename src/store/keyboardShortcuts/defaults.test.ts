import { expect, it } from "vitest";
import { DEFAULT_SHORTCUTS } from "./defaults";

it("快捷键的名字各不相同，说明不重复名字", () => {
  const labels = DEFAULT_SHORTCUTS.map(({ label }) => label);
  expect(new Set(labels).size).toBe(labels.length);
  for (const { label, description } of DEFAULT_SHORTCUTS) {
    if (description) expect(description, label).not.toContain(label);
  }
});
