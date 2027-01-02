import { createSignal } from "@/lib/state/signal";
import { EFFECTS, type VisualizationEffect } from "./effects";
import { dropStage, loadStage } from "./stageLoader";

/**
 * 可视化是可以选的拓展包：没添加时，各处的入口都不出现，代码也不下载。
 *
 * 只记一个「添加了没有」。没记过时看以前用没用过：存过画面、参数或样子，
 * 或者上次就停在可视化页，都算已经添加，升级后不会少东西。
 */
const KEY = "canto_visual_pack";
const SAVED_VISUALS = "visualization-store-v1";
const SAVED_SHELL = "ui-store-v2";

export const visualPack = createSignal(false);

const wasOnStage = (): boolean => {
  const saved = JSON.parse(localStorage.getItem(SAVED_SHELL) ?? "null") as {
    state?: { currentView?: string };
  } | null;
  return saved?.state?.currentView === "visualization";
};

/** 要赶在恢复上次的页面之前读：停在可视化页的人得先知道有没有这个包 */
export function readVisualPack(): void {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved !== null) {
      visualPack.set(saved === "1");
    } else if (localStorage.getItem(SAVED_VISUALS) !== null) {
      visualPack.set(true);
    } else if (wasOnStage()) {
      // 换了页面这条线索就没了，所以当场记下来
      saveVisualPack(true);
    } else {
      visualPack.set(false);
    }
  } catch {
    // 读不到就当没添加，再添加一次就好
  }
}

/** 没记下来返回 false，这次打开里照样有效 */
export function saveVisualPack(isOn: boolean): boolean {
  visualPack.set(isOn);
  try {
    localStorage.setItem(KEY, isOn ? "1" : "0");
    return true;
  } catch {
    return false;
  }
}

/** 14 张小图加一份画面代码 */
export const PACK_PARTS = EFFECTS.length + 1;
const PART_TIMEOUT_MS = 30_000;

export const effectImage = (id: VisualizationEffect): string => `/visualizations/${id}.webp`;

export interface PackDownload {
  status: "idle" | "loading" | "failed";
  /** 已经到手的小图 */
  images: ReadonlySet<VisualizationEffect>;
  hasCode: boolean;
}

const NOTHING: PackDownload = { status: "idle", images: new Set(), hasCode: false };
export const packDownload = createSignal<PackDownload>(NOTHING);

const patch = (next: Partial<PackDownload>) => packDownload.set({ ...packDownload.get(), ...next });

async function fetchImage(id: VisualizationEffect): Promise<void> {
  const response = await fetch(effectImage(id), { signal: AbortSignal.timeout(PART_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`${id} ${response.status}`);
  await response.blob();
  patch({ images: new Set(packDownload.get().images).add(id) });
}

/** 全都到手返回 true。断在半路的话，已经到手的留着，下次只下剩下的 */
export async function downloadVisualPack(): Promise<boolean> {
  if (packDownload.get().status === "loading") return false;
  patch({ status: "loading" });
  const { images, hasCode } = packDownload.get();
  const jobs = EFFECTS.filter(({ id }) => !images.has(id)).map(({ id }) => fetchImage(id));
  if (!hasCode) jobs.push(loadStage().then(() => patch({ hasCode: true })));
  const results = await Promise.allSettled(jobs);
  const isDone = results.every(({ status }) => status === "fulfilled");
  if (isDone) packDownload.set(NOTHING);
  else patch({ status: "failed" });
  return isDone;
}

/** 收起入口，把画面从内存里拿掉。选过的画面、参数和存下的样子都不动 */
export function dropVisualPack(): boolean {
  const isSaved = saveVisualPack(false);
  dropStage();
  return isSaved;
}
