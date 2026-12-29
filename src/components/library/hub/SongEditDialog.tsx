"use client";

import React, { useEffect } from "react";
import { SongEditForm } from "@/components/library/SongEditForm";
import type { Song } from "@/types/song";

interface SongEditDialogProps {
  song: Song;
  onSave: (song: Song) => void;
  onClose: () => void;
}

export function SongEditDialog({ song, onSave, onClose }: SongEditDialogProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);
  return (
    <div
      data-library-layer=""
      role="dialog"
      aria-modal="true"
      aria-label="编辑歌曲信息"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="w-full max-w-xl">
        <SongEditForm song={song} onSave={onSave} onCancel={onClose} />
      </div>
    </div>
  );
}
