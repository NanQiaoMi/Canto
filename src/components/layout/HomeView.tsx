"use client";

import React from "react";
import { useUiShellStore } from "@/store/uiShellStore";
import { HomeStage } from "./HomeStage";

export function HomeView() {
  const isHome = useUiShellStore((state) => state.currentView === "home");
  return isHome ? (
    <div className="paper absolute inset-0 z-20">
      <HomeStage />
    </div>
  ) : null;
}
