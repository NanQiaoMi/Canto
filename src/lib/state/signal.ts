import { useSyncExternalStore } from "react";

export interface Signal<T> {
  get: () => T;
  set: (next: T) => void;
  use: () => T;
}

/** 几处界面临时共用的一个值：不落盘，也不值得为它开一个 store */
export function createSignal<T>(initial: T): Signal<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  const get = () => value;
  return {
    get,
    set: (next) => {
      if (Object.is(next, value)) return;
      value = next;
      listeners.forEach((listener) => listener());
    },
    use: () => useSyncExternalStore(subscribe, get, () => initial),
  };
}
