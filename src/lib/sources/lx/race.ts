/**
 * 依次错开启动、谁先成功用谁。
 * 前一个失败了立刻启动下一个；都没动静时每隔 staggerMs 多启动一个，
 * 既不会被一台慢服务器拖住，也不会每次放歌都把所有服务器问一遍。
 */
export function raceStaggered<T>(
  tasks: readonly ((signal: AbortSignal) => Promise<T | null>)[],
  staggerMs: number,
  outerSignal?: AbortSignal
): Promise<T | null> {
  if (tasks.length === 0 || outerSignal?.aborted) return Promise.resolve(null);
  return new Promise((resolve) => {
    const controller = new AbortController();
    let next = 0;
    let running = 0;
    let done = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finish = (value: T | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      outerSignal?.removeEventListener("abort", onAbort);
      controller.abort();
      resolve(value);
    };
    const onAbort = () => finish(null);
    const launch = () => {
      clearTimeout(timer);
      if (done || next >= tasks.length) return;
      const task = tasks[next];
      next += 1;
      running += 1;
      timer = setTimeout(launch, staggerMs);
      task(controller.signal)
        .catch(() => null)
        .then((value) => {
          running -= 1;
          if (value !== null) finish(value);
          else if (next < tasks.length) launch();
          else if (running === 0) finish(null);
        });
    };
    outerSignal?.addEventListener("abort", onAbort, { once: true });
    launch();
  });
}
