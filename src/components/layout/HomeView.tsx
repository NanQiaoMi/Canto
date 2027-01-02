"use client";

import React from "react";
import { useShownView } from "@/hooks/useShownView";
import { HomeStage } from "./HomeStage";

export function HomeView() {
  const isHome = useShownView().view === "home";
  return isHome ? (
    <div className="paper absolute inset-0 z-20">
      <HomeStage />
    </div>
  ) : null;
}
