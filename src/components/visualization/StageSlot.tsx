"use client";

import { createElement, useSyncExternalStore } from "react";
import { getStage, setStageSource, subscribeStage } from "@/lib/visualization/stageLoader";

setStageSource(() => import("./VisualizationView").then((m) => m.VisualizationView));

const nothing = () => null;

/** 可视化的位置：下载好之前是空的，下载好之后一直挂着，由它自己显示和隐藏 */
export function StageSlot() {
  const Stage = useSyncExternalStore(subscribeStage, getStage, nothing);
  return Stage && createElement(Stage);
}
