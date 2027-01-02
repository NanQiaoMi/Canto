import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import { BackupTab } from "./BackupTab";

let container: HTMLDivElement;
let root: Root;
const click = (name: string) =>
  act(async () =>
    [...container.querySelectorAll<HTMLElement>("button")]
      .find((item) => (item.getAttribute("aria-label") ?? item.textContent) === name)!
      .click()
  );
const inUse = () =>
  [...container.querySelectorAll("b")]
    .find((item) => item.textContent === "在用")
    ?.parentElement?.querySelector("b")?.textContent;

beforeEach(async () => {
  localStorage.clear();
  useSourceConfigStore.getState().resetToDefaults();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(<BackupTab />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("音源的方案和备份", () => {
  it("换方案真的改了开关；之后自己动过就不再写在用", async () => {
    await click("用「只用平台」");
    expect(useSourceConfigStore.getState().sources.lx_custom.enabled).toBe(false);
    expect(inUse()).toBe("只用平台");
    await act(async () => useSourceConfigStore.getState().toggleSource("qq"));
    expect(inUse()).toBeUndefined();
  });

  it("恢复默认先问一句", async () => {
    await act(async () => useSourceConfigStore.getState().toggleSource("qq"));
    await click("恢复默认");
    expect(useSourceConfigStore.getState().sources.qq.enabled).toBe(false);
    await click("恢复默认");
    expect(useSourceConfigStore.getState().sources.qq.enabled).toBe(true);
  });

  it("方案和说明里没有行话", () => {
    expect(container.textContent).not.toMatch(/母带|抢答|Hi-Res|kbps/);
  });
});
