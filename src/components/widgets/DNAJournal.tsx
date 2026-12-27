"use client";

import React from "react";
import { motion } from "framer-motion";
import { Calendar, Fingerprint, Loader2, RefreshCcw, Share2, X, Zap } from "lucide-react";
import { Button, Surface } from "@/components/ui/base";
import { useKnowledgeStore } from "@/store/knowledgeStore";
import { useEmotionStore } from "@/store/emotionStore";
import { useGlassToast } from "@/components/shared/GlassToast";
import { useAIStore } from "@/store/aiStore";

export const DNAJournal: React.FC<{ onClose?: () => void }> = ({ onClose }) => {
  const dnaJournal = useKnowledgeStore((state) => state.dnaJournal);
  const isLoading = useKnowledgeStore((state) => state.isLoading);
  const generateDNAJournal = useKnowledgeStore((state) => state.generateDNAJournal);
  const points = useEmotionStore((state) => state.points);
  const { showToast } = useGlassToast();
  const isEnabled = useAIStore((state) => state.isEnabled);

  const handleGenerate = () => {
    if (!isEnabled) {
      showToast("AI 功能已暂停", "warning");
      return;
    }
    const taggedPoints = points.filter((p) => p.isTagged);
    if (taggedPoints.length === 0) {
      showToast("请先在星图中标记一些歌曲以生成听歌报告", "warning");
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
      `身份：${dnaJournal.archetype}`,
      `“${dnaJournal.motto}”`,
      `主导流派：${dnaJournal.genre}`,
      dnaJournal.description,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(report);
      showToast("报告文字已复制到剪贴板", "success");
    } catch {
      showToast("复制失败，请检查浏览器的剪贴板权限", "error");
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
    <div className="relative w-full">
      <Surface level="float" className="relative overflow-hidden p-6 text-fg">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-white/[0.04] to-transparent"
        />
        {/* Header Section */}
        <div className="relative mb-8 flex items-start justify-between gap-4 border-b border-line pb-5">
          <div>
            <h2 className="text-title font-semibold text-fg">听歌报告</h2>
            <p className="mt-0.5 text-caption text-fg-tertiary">基于已标记曲目的听歌分布摘要</p>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleGenerate}
              disabled={isLoading}
              aria-label="重新生成"
              title="重新生成"
              icon={<RefreshCcw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />}
              className="h-8 w-8 px-0"
            />
            {dnaJournal && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleShare}
                aria-label="复制报告"
                title="复制报告"
                icon={<Share2 className="h-4 w-4" />}
                className="h-8 w-8 px-0"
              />
            )}
            {onClose && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onClose}
                aria-label="关闭"
                title="关闭"
                icon={<X className="h-4 w-4" />}
                className="h-8 w-8 px-0"
              />
            )}
          </div>
        </div>

        {/* Main Identity Area */}
        <div className="flex min-h-[240px] flex-col justify-center">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center gap-4 py-12">
              <Loader2 className="h-8 w-8 animate-spin text-fg-secondary" aria-hidden="true" />
              <div className="text-body text-fg-secondary">正在统计听歌记录...</div>
            </div>
          ) : !dnaJournal ? (
            <div className="flex flex-col items-center justify-center space-y-5 py-10 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-card border border-line-strong bg-surface-content shadow-raise backdrop-blur-glass">
                <Fingerprint className="h-7 w-7 text-info" aria-hidden="true" />
              </div>
              <div className="space-y-3">
                <div className="text-subhead font-medium text-fg-secondary">暂无听歌记录</div>
                <Button variant="primary" size="md" onClick={handleGenerate}>
                  开启初始化协议 (重新同步)
                </Button>
              </div>
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-6"
            >
              <div className="space-y-3">
                <div className="inline-flex items-center rounded-control border border-sky-400/25 bg-sky-500/12 px-2.5 py-0.5 text-caption font-medium text-info">
                  身份：{dnaJournal.archetype}
                </div>
                <div className="border-l-2 border-info pl-4">
                  <h3 className="text-display font-semibold leading-snug text-fg">
                    “{dnaJournal.motto}”
                  </h3>
                </div>
              </div>

              <Surface
                level="content"
                className="relative space-y-2 overflow-hidden border border-line-strong p-4 shadow-raise backdrop-blur-glass transition-shadow hover:shadow-float"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white/[0.04] to-transparent"
                />
                <div className="relative text-caption font-medium text-info">听歌分布</div>
                <p className="relative text-body leading-relaxed text-fg-secondary">
                  {dnaJournal.description}
                </p>
              </Surface>

              <div className="grid grid-cols-2 gap-4">
                <Surface
                  level="content"
                  className="relative space-y-1.5 overflow-hidden border border-line-strong p-4 shadow-raise backdrop-blur-glass transition-shadow hover:shadow-float"
                >
                  <div className="flex items-center gap-1.5 text-caption text-warning">
                    <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                    主导流派
                  </div>
                  <div className="truncate text-subhead font-semibold text-fg">
                    {dnaJournal.genre}
                  </div>
                </Surface>
                <Surface
                  level="content"
                  className="relative space-y-1.5 overflow-hidden border border-line-strong p-4 shadow-raise backdrop-blur-glass transition-shadow hover:shadow-float"
                >
                  <div className="flex items-center gap-1.5 text-caption text-success">
                    <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                    生成时间
                  </div>
                  <div className="text-subhead font-semibold tabular-nums text-fg">
                    {formattedDate}
                  </div>
                </Surface>
              </div>
            </motion.div>
          )}
        </div>

        {/* Footer Section */}
        <div className="mt-8 flex items-center justify-between border-t border-line pt-4">
          <span className="text-caption text-fg-tertiary">听歌统计</span>
          {dnaJournal && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleGenerate}
              disabled={isLoading}
              icon={<RefreshCcw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />}
            >
              重新生成
            </Button>
          )}
        </div>
      </Surface>
    </div>
  );
};

/** 弹窗外壳：面板关闭后组件可能仍被保活，必须按 isOpen 决定是否渲染。 */
export const DNAJournalPanel: React.FC<{ isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="听歌报告"
        onClick={(event) => event.stopPropagation()}
        className="max-h-[86vh] w-full max-w-2xl overflow-y-auto rounded-float custom-scrollbar"
      >
        <DNAJournal onClose={onClose} />
      </div>
    </div>
  );
};
