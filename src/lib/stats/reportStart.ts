import { createSignal } from "@/lib/state/signal";

/** 听歌报告打开时先看哪一页；看过一次就回到小册子 */
export const reportStart = createSignal<"booklet" | "awards">("booklet");
