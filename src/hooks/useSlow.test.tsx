import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { useSlow } from "./useSlow";

function Probe({ busy }: { busy: boolean }) {
  return <p>{useSlow(busy) ? "慢" : "快"}</p>;
}

afterEach(() => vi.useRealTimers());

it("0.3 秒内做完就不提示，超过才提示，做完立刻收起", async () => {
  vi.useFakeTimers();
  const host = document.createElement("div");
  const root = createRoot(host);
  const show = (busy: boolean) => act(async () => root.render(<Probe busy={busy} />));
  const wait = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));

  await show(true);
  await wait(250);
  await show(false);
  await wait(200);
  expect(host.textContent).toBe("快");

  await show(true);
  await wait(299);
  expect(host.textContent).toBe("快");
  await wait(1);
  expect(host.textContent).toBe("慢");
  await show(false);
  expect(host.textContent).toBe("快");
  await act(async () => root.unmount());
});
