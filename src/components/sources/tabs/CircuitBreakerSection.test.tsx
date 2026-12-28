import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { endpointCircuitBreaker } from "@/services/EndpointCircuitBreaker";
import { httpCircuitBreaker, resetHttpState } from "@/services/http/client";
import { CircuitBreakerSection } from "./CircuitBreakerSection";

describe("CircuitBreakerSection", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    resetHttpState();
    endpointCircuitBreaker.resetAll();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    resetHttpState();
    endpointCircuitBreaker.resetAll();
    vi.useRealTimers();
  });

  it("renders empty state when no source endpoint is cooling", async () => {
    await act(async () => {
      root.render(<CircuitBreakerSection />);
    });

    const section = container.querySelector('[data-testid="circuit-breaker-section"]');
    expect(section).not.toBeNull();
    expect(section?.textContent).toContain("现在没有停用的音源");

    const resetAllBtn = Array.from(section?.querySelectorAll("button") ?? []).find((b) =>
      b.textContent?.includes("全部恢复")
    ) as HTMLButtonElement | undefined;
    expect(resetAllBtn?.disabled).toBe(true);
  });

  it("displays cooling entries, supports refreshing, resetting one host, and resetting all", async () => {
    httpCircuitBreaker.recordFailure("http://localhost:3000/api/qq/search", "502");
    httpCircuitBreaker.recordFailure("http://localhost:3000/api/qq/search", "502");
    endpointCircuitBreaker.recordFailure("music.163.com", "ECONNRESET");

    await act(async () => {
      root.render(<CircuitBreakerSection />);
    });

    expect(container.textContent).toContain("http://localhost:3000/api/qq");
    expect(container.textContent).toContain("music.163.com");
    expect(container.textContent).toContain("停用中");

    const singleResetButtons = Array.from(container.querySelectorAll("button")).filter(
      (b) => b.textContent === "恢复"
    );
    expect(singleResetButtons).toHaveLength(2);

    await act(async () => {
      singleResetButtons[0].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.querySelector('[role="status"]')?.textContent).toContain("已恢复");

    endpointCircuitBreaker.recordFailure("y.qq.com", "timeout");
    const refreshBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("刷新")
    );
    await act(async () => {
      refreshBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.textContent).toContain("y.qq.com");

    const resetAllBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("全部恢复")
    );
    await act(async () => {
      resetAllBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.querySelector('[role="status"]')?.textContent).toContain("已经全部恢复");
    expect(container.textContent).toContain("现在没有停用的音源");
  });
});
