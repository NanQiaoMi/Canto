import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PageShown, useGradualCount } from "./useGradualCount";

function Probe({ total }: { total: number }) {
  return <p>{useGradualCount(total)}</p>;
}

describe("useGradualCount", () => {
  afterEach(() => vi.useRealTimers());

  it("先画一批，之后补到一行不少", async () => {
    vi.useFakeTimers();
    const host = document.createElement("div");
    const root = createRoot(host);
    await act(async () => root.render(<Probe total={236} />));
    expect(host.textContent).toBe("20");
    for (let batch = 0; batch < 12; batch += 1) {
      await act(async () => vi.advanceTimersByTimeAsync(16));
    }
    expect(host.textContent).toBe("236");
    await act(async () => root.unmount());
  });

  it("藏起来就停，回来接着画", async () => {
    vi.useFakeTimers();
    const host = document.createElement("div");
    const root = createRoot(host);
    const show = (isShown: boolean) =>
      act(async () =>
        root.render(
          <PageShown.Provider value={isShown}>
            <Probe total={60} />
          </PageShown.Provider>
        )
      );
    await show(false);
    await act(async () => vi.advanceTimersByTimeAsync(200));
    expect(host.textContent).toBe("20");
    await show(true);
    for (let batch = 0; batch < 3; batch += 1) {
      await act(async () => vi.advanceTimersByTimeAsync(16));
    }
    expect(host.textContent).toBe("60");
    await act(async () => root.unmount());
  });
});
