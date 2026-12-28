"use client";

import React from "react";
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
      className={`text-left ${className}`}
    >
      {labels.map((label, index) => (
        <React.Fragment key={label}>
          {index > 0 && <span aria-hidden="true"> · </span>}
          <span>{label}</span>
        </React.Fragment>
      ))}
    </button>
  );
};
