import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useThemeStore } from "@/store/themeStore";
import { useDayNight } from "./useDayNight";
import { useThemeVars } from "./useThemeVars";

const screen = vi.hoisted(() => ({ canAnimate: vi.fn(() => false), changeScreen: vi.fn() }));
vi.mock("@/lib/theme/screenChange", () => screen);

let host: HTMLElement;
let root: Root;
function Probe() {
  useThemeVars();
  return <button type="button" onClick={useDayNight().toggle} />;
}

beforeEach(() => {
  vi.clearAllMocks();
  useThemeStore.setState({ themeMode: "light" });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root.render(<Probe />));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const toggle = () => host.querySelector("button")!.click();

it("switches straight away when nothing may move", () => {
  screen.canAnimate.mockReturnValue(false);
  act(() => toggle());
  expect(document.documentElement.classList.contains("dark")).toBe(true);
  expect(screen.changeScreen).not.toHaveBeenCalled();
});

it("turns the paper over, and changes the theme only inside that move", () => {
  screen.canAnimate.mockReturnValue(true);
  act(() => toggle());
  expect(useThemeStore.getState().themeMode).toBe("light");
  const [kind, update] = screen.changeScreen.mock.calls[0];
  expect(kind).toBe("paper");
  act(() => update());
  expect(useThemeStore.getState().themeMode).toBe("dark");
});
