import { useCallback, useEffect, useRef, useState } from "react";
import { createAudioWorkerPool, type AudioWorkerPool } from "@/lib/audio/workerPool";

interface QueueTask {
  id: string;
  status: string;
}

interface ToolQueueOptions<T extends QueueTask> {
  tasks: readonly T[];
  /** 做一个；出错就抛 */
  convert: (task: T, pool: AudioWorkerPool, onProgress: (percent: number) => void) => Promise<Blob>;
  onStart: (task: T) => void;
  onProgress: (task: T, percent: number) => void;
  onDone: (task: T, output: Blob) => void;
  onFail: (task: T, reason: string) => void;
  /** 停下的放回去等着，下次还能接着做 */
  onStop: (task: T) => void;
}

/** 一个一个往下做，每个都能单独停。格式转换和 DSD 转换共用 */
export function useToolQueue<T extends QueueTask>(options: ToolQueueOptions<T>) {
  const latest = useRef(options);
  const running = useRef<{ id: string; pool: AudioWorkerPool; stop: () => void } | null>(null);
  const isBusy = useRef(false);
  const isAllStopped = useRef(false);
  const [isRunning, setIsRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    latest.current = options;
  });

  const stopAll = useCallback(() => {
    isAllStopped.current = true;
    running.current?.stop();
  }, []);

  const stop = useCallback((id: string) => {
    if (running.current?.id === id) running.current.stop();
  }, []);

  const start = useCallback(async () => {
    if (isBusy.current) return;
    isBusy.current = true;
    isAllStopped.current = false;
    setIsRunning(true);
    const makePool = () =>
      createAudioWorkerPool(
        () =>
          new Worker(new URL("../workers/conversion.worker.ts", import.meta.url), {
            type: "module",
          }),
        { maxWorkers: 1 }
      );
    let pool = makePool();
    const tried = new Set<string>();
    // 每次都看最新的列表：做的时候加进来的接着做，移走的不做
    const next = () =>
      latest.current.tasks.find((task) => task.status === "pending" && !tried.has(task.id));

    for (let task = next(); task && !isAllStopped.current; task = next()) {
      const current = task;
      tried.add(current.id);
      let isStopped = false;
      let halt: (reason: Error) => void = () => undefined;
      const halted = new Promise<never>((_resolve, reject) => {
        halt = reject;
      });
      running.current = {
        id: current.id,
        pool,
        stop: () => {
          isStopped = true;
          halt(new Error("stopped"));
          running.current?.pool.terminateAll();
        },
      };
      setSecondsLeft(null);
      latest.current.onStart(current);
      const startedAt = performance.now();
      try {
        const output = await Promise.race([
          latest.current.convert(current, pool, (percent) => {
            if (isStopped) return;
            latest.current.onProgress(current, percent);
            const spent = (performance.now() - startedAt) / 1000;
            // 刚开始那几下估不准
            if (percent >= 5 && spent > 1) setSecondsLeft((spent / percent) * (100 - percent));
          }),
          halted,
        ]);
        latest.current.onDone(current, output);
      } catch (error) {
        if (isStopped) latest.current.onStop(current);
        else latest.current.onFail(current, error instanceof Error ? error.message : "没转成");
      }
      if (isStopped) pool = makePool();
    }

    // 立即释放 FFmpeg 占用的内存，不等空闲超时
    pool.terminateAll();
    running.current = null;
    isBusy.current = false;
    setSecondsLeft(null);
    setIsRunning(false);
  }, []);

  useEffect(() => stopAll, [stopAll]);

  return { isRunning, secondsLeft, start, stop, stopAll };
}
