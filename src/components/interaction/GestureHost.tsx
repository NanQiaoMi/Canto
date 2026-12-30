"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { PanelErrorBoundary } from "@/components/shared/PanelErrorBoundary";
import { useGestureSettingsStore } from "@/store/gestureSettingsStore";

const GestureController = dynamic(
  () => import("./GestureController").then((m) => m.GestureController),
  { ssr: false }
);
const GestureFeedback = dynamic(() => import("./GestureFeedback").then((m) => m.GestureFeedback), {
  ssr: false,
});

/** 隔空手势：第一次打开时才下载；关掉后留着，好把「已关闭」说完 */
export function GestureHost() {
  const enabled = useGestureSettingsStore((state) => state.enabled);
  const [wasEnabled, setWasEnabled] = useState(enabled);
  if (enabled && !wasEnabled) setWasEnabled(true);
  if (!enabled && !wasEnabled) return null;
  return (
    <PanelErrorBoundary panelName="隔空手势" silent>
      <GestureController />
      <GestureFeedback />
    </PanelErrorBoundary>
  );
}
