import type { ComponentType } from "react";

/**
 * 可视化的代码第一次用到时才下载，之后一直留着，再切不重建。
 * 从哪里下载由 StageSlot 登记（lib 不能引用组件）；没登记过就当作已经在了。
 */
type StageSource = () => Promise<ComponentType>;

let source: StageSource | null = null;
let stage: ComponentType | null = null;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();

export function setStageSource(next: StageSource | null): void {
  source = next;
  stage = null;
  pending = null;
}

export const getStage = (): ComponentType | null => stage;
export const isStageReady = (): boolean => !source || stage !== null;

export function subscribeStage(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 正在下载就等同一次；失败了下次重新下载 */
export function loadStage(): Promise<void> {
  if (!source || stage) return Promise.resolve();
  pending ??= source()
    .then((loaded) => {
      stage = loaded;
      listeners.forEach((listener) => listener());
    })
    .finally(() => (pending = null));
  return pending;
}

/** 不要了：从页面上拿掉，下次用到再装回来 */
export function dropStage(): void {
  if (!stage) return;
  stage = null;
  listeners.forEach((listener) => listener());
}

/** 指到入口就先下载，点下去不用等；没下载成也不吭声，真点的时候再说 */
export const preloadStage = (): void => void loadStage().catch(() => undefined);
