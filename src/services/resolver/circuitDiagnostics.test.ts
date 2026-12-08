import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { endpointCircuitBreaker } from "@/services/EndpointCircuitBreaker";
import { httpCircuitBreaker, resetHttpState } from "@/services/http/client";
import {
  getCircuitCoolingEntries,
  resetAllCircuitEntries,
  resetCircuitEntry,
} from "./circuitDiagnostics";

describe("circuitDiagnostics", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    resetHttpState();
    endpointCircuitBreaker.resetAll();
  });

  afterEach(() => {
    resetHttpState();
    endpointCircuitBreaker.resetAll();
    vi.useRealTimers();
  });

  it("merges open/half-open HTTP circuits and endpoint cooling hosts, sorted by remaining seconds", () => {
    httpCircuitBreaker.recordFailure("http://localhost:3000/api/qq", "502");
    httpCircuitBreaker.recordFailure("http://localhost:3000/api/qq", "502");

    endpointCircuitBreaker.recordFailure("api.kugou.com", "timeout");
    endpointCircuitBreaker.recordFailure("api.kugou.com", "timeout");

    httpCircuitBreaker.recordFailure("api.kugou.com", "timeout");
    httpCircuitBreaker.recordFailure("api.kugou.com", "timeout");

    const entries = getCircuitCoolingEntries(1_000_000);
    expect(entries).toHaveLength(2);

    expect(entries[0]).toMatchObject({
      id: "api.kugou.com",
      host: "api.kugou.com",
      state: "open",
      failures: 2,
      remainingSeconds: 300,
      origin: "both",
    });

    expect(entries[1]).toMatchObject({
      id: "http://localhost:3000/api/qq",
      host: "http://localhost:3000/api/qq",
      state: "open",
      failures: 2,
      remainingSeconds: 30,
      lastErrorReason: "502",
      origin: "http",
    });

    vi.setSystemTime(1_031_000);
    const afterHalfOpen = getCircuitCoolingEntries(1_031_000);
    const qqEntry = afterHalfOpen.find((e) => e.id === "http://localhost:3000/api/qq");
    expect(qqEntry?.state).toBe("half-open");
    expect(qqEntry?.remainingSeconds).toBe(0);
  });

  it("resets a single circuit entry or all circuit entries across both breakers", () => {
    httpCircuitBreaker.recordFailure("http://localhost:3000/api/qq", "502");
    httpCircuitBreaker.recordFailure("http://localhost:3000/api/qq", "502");
    endpointCircuitBreaker.recordFailure("music.163.com", "ECONNRESET");

    expect(getCircuitCoolingEntries(1_000_000)).toHaveLength(2);

    resetCircuitEntry("http://localhost:3000/api/qq");
    expect(getCircuitCoolingEntries(1_000_000).map((e) => e.id)).toEqual(["music.163.com"]);

    resetAllCircuitEntries();
    expect(getCircuitCoolingEntries(1_000_000)).toEqual([]);
  });
});
