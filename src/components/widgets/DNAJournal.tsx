"use client";

import React from "react";
import { SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import { ListeningRings } from "@/components/stats/ListeningRings";
import { usePanelStore } from "@/store/panelStore";
import { useKnowledgeStore } from "@/store/knowledgeStore";
import { useEmotionStore } from "@/store/emotionStore";
import { useGlassToast } from "@/components/shared/GlassToast";
import { useAIStore } from "@/store/aiStore";

export const DNAJournalPanel: React.FC<{ isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose,
}) => {
  const openPanel = usePanelStore((state) => state.openPanel);
  const dnaJournal = useKnowledgeStore((state) => state.dnaJournal);
  const isLoading = useKnowledgeStore((state) => state.isLoading);
  const generateDNAJournal = useKnowledgeStore((state) => state.generateDNAJournal);
  const points = useEmotionStore((state) => state.points);
  const { showToast } = useGlassToast();
  const isEnabled = useAIStore((state) => state.isEnabled);

  const handleGenerate = () => {
    if (!isEnabled) {
      showToast("AI 现在是关着的，先去 AI 设置里打开", "warning");
      return;
    }
    const taggedPoints = points.filter((p) => p.isTagged);
    if (taggedPoints.length === 0) {
      showToast("先打开一次情感矩阵，让每首歌有个位置", "warning");
      return;
    }

    const totalSongs = taggedPoints.length;
    const avgV = taggedPoints.reduce((acc, p) => acc + (p.x || 0), 0) / totalSongs;
    const avgE = taggedPoints.reduce((acc, p) => acc + (p.y || 0), 0) / totalSongs;

    const genres = Array.from(new Set(taggedPoints.flatMap((p) => p.tags || [])));
    let dominantQuadrant = "Q1";
    if (avgV < 0 && avgE >= 0) dominantQuadrant = "Q2";
    else if (avgV < 0 && avgE < 0) dominantQuadrant = "Q3";
    else if (avgV >= 0 && avgE < 0) dominantQuadrant = "Q4";

    generateDNAJournal({
      totalSongs,
      averageValence: avgV,
      averageEnergy: avgE,
      dominantQuadrant,
      genres,
    });
  };

  const handleShare = async () => {
    if (!dnaJournal) return;
    const report = [
      `听歌报告 ${formattedDate}`,
      `像是：${dnaJournal.archetype}`,
      `“${dnaJournal.motto}”`,
      `偏爱：${dnaJournal.genre}`,
      dnaJournal.description,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(report);
      showToast("已复制", "success");
    } catch {
      showToast("没复制成，看看浏览器有没有允许复制", "error");
    }
  };

  const formattedDate = dnaJournal
    ? new Date(dnaJournal.timestamp).toLocaleDateString("zh-CN", {
        year: "numeric",
        month: "numeric",
        day: "numeric",
      })
    : new Date().toLocaleDateString("zh-CN", { year: "numeric", month: "numeric", day: "numeric" });

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="听歌报告"
      actions={
        <>
          {dnaJournal && <Word onClick={() => void handleShare()}>复制</Word>}
          <Word onClick={() => openPanel("statsAchievements")}>统计和成就</Word>
        </>
      }
      footer={
        <>
          <span className="flex-1 basis-60 text-body text-soft">
            按情感矩阵里 {points.filter((p) => p.isTagged).length} 首歌的位置，让 AI
            写一段。每次会问一回 AI。
          </span>
          <button
            type="button"
            className={sheetStyles.solid}
            disabled={isLoading}
            onClick={handleGenerate}
          >
            {isLoading ? "正在写" : dnaJournal ? "重写一份" : "写一份"}
          </button>
        </>
      }
    >
      <div className={`${sheetStyles.body} mt-5`}>
        <ListeningRings />
        <h3 className={sheetStyles.group}>AI 写的一段</h3>
        {dnaJournal ? (
          <>
            <div className={sheetStyles.now}>
              <div className={sheetStyles.text}>
                <span>你像是</span>
                <b className={sheetStyles.big}>{dnaJournal.archetype}</b>
              </div>
            </div>
            <p className="mt-6 text-display font-black leading-snug">{dnaJournal.motto}</p>
            <p className="my-4 leading-relaxed">{dnaJournal.description}</p>
            <div className={sheetStyles.row}>
              <b className={`${sheetStyles.name} flex-1`}>偏爱</b>
              <span>{dnaJournal.genre}</span>
            </div>
            <div className={sheetStyles.row}>
              <b className={`${sheetStyles.name} flex-1`}>哪天写的</b>
              <span>{formattedDate}</span>
            </div>
          </>
        ) : (
          <div className="py-4 text-soft">
            <p>还没有写过。</p>
            {points.length === 0 && (
              <p className="mt-2">
                要先有每首歌的位置。
                <Word className="ml-2 text-ink" onClick={() => openPanel("emotionMatrix")}>
                  打开情感矩阵
                </Word>
              </p>
            )}
          </div>
        )}
      </div>
    </SideSheet>
  );
};
