import { endpointCircuitBreaker } from "@/services/EndpointCircuitBreaker";
import { getHostCircuitStates, httpCircuitBreaker } from "@/services/http/client";

export interface CircuitCoolingEntry {
  id: string;
  host: string;
  state: "open" | "half-open";
  failures: number;
  remainingSeconds: number;
  lastErrorReason: string;
  origin: "http" | "endpoint" | "both";
}

export function getCircuitCoolingEntries(now = Date.now()): CircuitCoolingEntry[] {
  const byId = new Map<string, CircuitCoolingEntry>();

  for (const c of getHostCircuitStates()) {
    if (c.state !== "open" && c.state !== "half-open") continue;
    const remainingSeconds =
      c.state === "open" ? Math.max(0, Math.ceil((c.openUntil - now) / 1000)) : 0;
    byId.set(c.key, {
      id: c.key,
      host: c.key,
      state: c.state,
      failures: c.failures,
      remainingSeconds,
      lastErrorReason: c.lastErrorReason,
      origin: "http",
    });
  }

  for (const ep of endpointCircuitBreaker.getCoolingHosts()) {
    const existing = byId.get(ep.host);
    if (existing) {
      existing.origin = "both";
      existing.failures = Math.max(existing.failures, ep.failureCount);
      existing.remainingSeconds = Math.max(existing.remainingSeconds, ep.remainingSeconds);
      if (!existing.lastErrorReason && ep.lastErrorReason) {
        existing.lastErrorReason = ep.lastErrorReason;
      }
      continue;
    }

    byId.set(ep.host, {
      id: ep.host,
      host: ep.host,
      state: "open",
      failures: ep.failureCount,
      remainingSeconds: ep.remainingSeconds,
      lastErrorReason: ep.lastErrorReason,
      origin: "endpoint",
    });
  }

  return [...byId.values()].sort(
    (a, b) =>
      b.remainingSeconds - a.remainingSeconds ||
      b.failures - a.failures ||
      a.host.localeCompare(b.host)
  );
}

export function resetCircuitEntry(hostOrKey: string): void {
  httpCircuitBreaker.recordSuccess(hostOrKey);
  endpointCircuitBreaker.recordSuccess(hostOrKey);
}

export function resetAllCircuitEntries(): void {
  httpCircuitBreaker.reset();
  endpointCircuitBreaker.resetAll();
}
