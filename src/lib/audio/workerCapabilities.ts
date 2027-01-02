/**
 * Web Worker capability detection and defensive worker creation.
 *
 * Transfer semantics (S7-3): audio payloads must travel as transferables, i.e.
 * `worker.postMessage(message, [buffer])`. The sender's `ArrayBuffer` is then
 * *detached* (`buffer.byteLength === 0`) and must never be read again; the
 * worker owns the memory. When workers are unavailable we fail explicitly
 * instead of silently falling back to a blocking main-thread conversion.
 */
export const WORKER_UNAVAILABLE_MESSAGE =
  "Web Worker is unavailable in this environment; conversion was skipped";

export function canUseWorker(scope: typeof globalThis = globalThis): boolean {
  try {
    return typeof (scope as { Worker?: unknown }).Worker === "function";
  } catch {
    return false;
  }
}

/**
 * `create` must contain the literal `new Worker(new URL("./x.worker.ts", import.meta.url))`.
 * Bundlers only compile a worker when they see that exact expression; passing a bare URL
 * around ships the raw .ts file, which browsers refuse to run (scripts/check-worker-bundles.mjs).
 */
export function createAudioWorker(
  create: () => Worker,
  scope: typeof globalThis = globalThis
): Worker | null {
  if (!canUseWorker(scope)) {
    return null;
  }

  try {
    return create();
  } catch {
    return null;
  }
}
