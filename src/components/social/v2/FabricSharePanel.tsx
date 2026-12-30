"use client";

import React, { useState, useCallback } from "react";
import { SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import { NothingPlaying } from "@/components/library/EmptyLibrary";
import { toast } from "@/components/shared/GlassToast";
import { usePlayerStore } from "@/store/playerStore";
import { PosterSheet } from "../PosterSheet";
import FabricCanvas from "./FabricCanvas";
import FabricControls from "./FabricControls";

interface FabricSharePanelProps {
  isOpen: boolean;
  onClose: () => void;
  onSwitchBack?: () => void;
}

export const FabricSharePanel: React.FC<FabricSharePanelProps> = ({
  isOpen,
  onClose,
  onSwitchBack,
}) => {
  const currentSong = usePlayerStore((state) => state.currentSong);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  // Store for triggering export in the canvas component
  const [exportTrigger, setExportTrigger] = useState<number>(0);
  const [copyTrigger, setCopyTrigger] = useState<number>(0);

  const handleExportComplete = useCallback((dataUrl: string, isCopy: boolean) => {
    setIsGenerating(false);
    if (!dataUrl) {
      toast.error("没做成，再试一次");
      return;
    }

    if (isCopy) {
      fetch(dataUrl)
        .then((res) => res.blob())
        .then((blob) => navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]))
        .then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        })
        .catch(() => toast.error("没复制成，用「存成图片」吧"));
    } else {
      const link = document.createElement("a");
      link.download = `poster-${Date.now()}.png`;
      link.href = dataUrl;
      link.click();
      toast.success("海报存好了");
    }
  }, []);

  const handleSaveImage = () => {
    if (isGenerating) return;
    setIsGenerating(true);
    setExportTrigger(Date.now());
  };

  const handleCopyImage = () => {
    if (isGenerating) return;
    setIsGenerating(true);
    setCopyTrigger(Date.now());
  };

  if (!currentSong) {
    return (
      <SideSheet isOpen={isOpen} onClose={onClose} title="自由摆放">
        <NothingPlaying hint="海报上印的是正在放的这首，先放一首。" />
      </SideSheet>
    );
  }

  return (
    <PosterSheet
      isOpen={isOpen}
      onClose={onClose}
      title="自由摆放"
      actions={onSwitchBack && <Word onClick={onSwitchBack}>回到现成的样子</Word>}
      preview={
        <FabricCanvas
          song={currentSong}
          exportTrigger={exportTrigger}
          copyTrigger={copyTrigger}
          onExportComplete={handleExportComplete}
        />
      }
      footer={
        <>
          <Word disabled={isGenerating} onClick={handleCopyImage}>
            {copied ? "已复制" : "复制"}
          </Word>
          <button
            type="button"
            className={sheetStyles.solid}
            disabled={isGenerating}
            onClick={handleSaveImage}
          >
            {isGenerating ? "正在存" : "存成图片"}
          </button>
        </>
      }
    >
      <p className="text-soft">直接在图上拖，拉角可以放大，双击文字可以改。</p>
      <FabricControls />
    </PosterSheet>
  );
};
