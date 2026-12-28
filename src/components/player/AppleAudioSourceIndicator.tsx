"use client";

import React from "react";
import { ChevronRight } from "lucide-react";
import { describeSongQuality } from "@/lib/audio/describeSongQuality";
import { usePlayerStore } from "@/store/playerStore";
import { useSourceConfigStore } from "@/store/sourceConfigStore";

interface AppleAudioSourceIndicatorProps {
  className?: string;
}

export const AppleAudioSourceIndicator: React.FC<AppleAudioSourceIndicatorProps> = ({
  className = "",
}) => {
  const currentSong = usePlayerStore((state) => state.currentSong);
  const openManagementModal = useSourceConfigStore((state) => state.openManagementModal);

  const details = describeSongQuality(currentSong);
  const labels = details.length > 0 ? details : ["音源管理"];

  return (
    <button
      type="button"
      title="音源管理"
      onClick={(e) => {
        e.stopPropagation();
        openManagementModal("matrix");
      }}
      className={`group inline-flex shrink-0 select-none items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-white/[0.04] px-3 py-1.5 text-caption text-fg-secondary transition-colors hover:border-line-strong hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${className}`}
    >
      {labels.map((label, index) => (
        <React.Fragment key={label}>
          {index > 0 && <span className="text-fg-tertiary">·</span>}
          <span>{label}</span>
        </React.Fragment>
      ))}
      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-fg-tertiary" />
    </button>
  );
};
