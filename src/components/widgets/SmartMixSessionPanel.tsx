"use client";

import React from "react";
import { SideSheet, sheetStyles } from "@/components/paper/SideSheet";
import { QuickMixRow } from "./QuickMixRow";
import { SmartMixSessionCard } from "./SmartMixSessionCard";

interface SmartMixSessionPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

/** 智能混音（PR-4：合并原 灵感瞬间 / 智能偏好矩阵，旧面板名映射到这里）。 */
export function SmartMixSessionPanel({ isOpen, onClose }: SmartMixSessionPanelProps) {
  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="智能混音" width={620}>
      <div className={`${sheetStyles.body} mt-5 pb-8`}>
        <QuickMixRow onPlayed={onClose} />
        <SmartMixSessionCard />
      </div>
    </SideSheet>
  );
}
