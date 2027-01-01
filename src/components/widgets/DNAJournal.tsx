"use client";

import React, { useEffect, useState } from "react";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import { ReportBooklet } from "@/components/stats/report/ReportBooklet";
import { WritingText } from "@/components/stats/report/ReportPages";
import { StatsAwards, StatsDetail } from "@/components/stats/StatsViews";
import { useReport } from "@/components/stats/report/useReport";
import { reportStart } from "@/lib/stats/reportStart";
import { REPORT_SPANS, reportText, type ReportSpan } from "@/lib/stats/report";
import { usePanelStore } from "@/store/panelStore";
import { useKnowledgeStore } from "@/store/knowledgeStore";
import { useEmotionStore } from "@/store/emotionStore";
import { useGlassToast } from "@/components/shared/GlassToast";
import { useAIStore } from "@/store/aiStore";

interface DNAJournalPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

/** 听歌报告：从播放记录印成的小册子。AI 那一段写不写都行 */
export const DNAJournalPanel: React.FC<DNAJournalPanelProps> = ({ isOpen, onClose }) => (
  <SideSheet
    isOpen={isOpen}
    onClose={onClose}
    title="听歌报告"
    full
    // 大标题和「关闭」在里面：上面的几个词要知道看的是哪段时间
    header={<ReportContent onClose={onClose} />}
  >
    {null}
  </SideSheet>
);

type ReportView = "booklet" | "detail" | "awards";
const VIEWS = [
  ["booklet", "小册子"],
  ["detail", "细看"],
  ["awards", "成就"],
] as const;

function ReportContent({ onClose }: { onClose: () => void }) {
  const [view, setView] = useState<ReportView>(reportStart.get);
  useEffect(() => reportStart.set("booklet"), []);
  const [span, setSpan] = useState<ReportSpan>("all");
  const [isPrinting, setIsPrinting] = useState(false);
  const report = useReport(span);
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
      showToast("先打开一次情绪矩阵，让每首歌有个位置", "warning");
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

  const writtenOn = dnaJournal && new Date(dnaJournal.timestamp).toLocaleDateString("zh-CN");

  const copy = async () => {
    const written = dnaJournal && [
      `AI 写的一段（${writtenOn}）`,
      `你像是：${dnaJournal.archetype}`,
      dnaJournal.motto,
      dnaJournal.description,
      `偏爱：${dnaJournal.genre}`,
    ];
    const parts = [report && reportText(report), written?.join("\n")];
    try {
      await navigator.clipboard.writeText(parts.filter(Boolean).join("\n\n"));
      showToast("复制好了", "success");
    } catch {
      showToast("没复制成，看看浏览器有没有允许复制", "error");
    }
  };

  const tagged = points.filter((point) => point.isTagged).length;
  const writingPage = (
    <>
      {dnaJournal ? (
        <>
          <WritingText writing={dnaJournal} />
          <p className="mt-3 text-soft">{writtenOn}写的</p>
        </>
      ) : (
        <p className="mt-3 text-subhead">还没有写过。不写也不缺什么，别的页都是照记录印的。</p>
      )}
      <p className="mt-4 text-subhead text-soft">
        {tagged > 0
          ? `按情绪矩阵里 ${tagged} 首歌的位置，让 AI 写一段。每次会问一回 AI。`
          : "让 AI 写一段，要先有每首歌在情绪矩阵里的位置。"}
      </p>
      <p className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 text-subhead">
        <button
          type="button"
          className={sheetStyles.solid}
          disabled={isLoading}
          onClick={handleGenerate}
        >
          {isLoading ? "正在写" : dnaJournal ? "重写一份" : "写一份"}
        </button>
        {tagged === 0 && <Word onClick={() => openPanel("emotionMatrix")}>打开情绪矩阵</Word>}
      </p>
    </>
  );

  return (
    <>
      <div className={sheetStyles.head}>
        <h2 className={sheetStyles.title} style={{ fontSize: "clamp(38px, 4vw, 60px)" }}>
          听歌报告
        </h2>
        <div className={`${sheetStyles.acts} items-center`}>
          <div className="max-[759px]:w-full">
            <TextTabs label="看哪一页" value={view} options={VIEWS} onChange={setView} />
          </div>
          {view === "booklet" && (
            <>
              <div className="border-l border-line pl-[22px] max-[759px]:mb-2 max-[759px]:w-full max-[759px]:border-0 max-[759px]:pl-0">
                <TextTabs label="哪段时间" value={span} options={REPORT_SPANS} onChange={setSpan} />
              </div>
              {report && (
                <Word disabled={isPrinting} onClick={() => setIsPrinting(true)}>
                  {isPrinting ? "正在画" : "存成长图"}
                </Word>
              )}
              {(report || dnaJournal) && <Word onClick={() => void copy()}>复制</Word>}
            </>
          )}
        </div>
        <Word title="关闭（Esc）" className={sheetStyles.close} onClick={onClose}>
          关闭
        </Word>
      </div>
      {view !== "booklet" ? (
        <div className={`${sheetStyles.body} custom-scrollbar mt-6`}>
          {view === "detail" ? <StatsDetail /> : <StatsAwards />}
        </div>
      ) : report ? (
        <ReportBooklet
          report={report}
          writing={dnaJournal}
          writingPage={writingPage}
          isPrinting={isPrinting}
          onPrinted={() => setIsPrinting(false)}
        />
      ) : (
        <div className={`${sheetStyles.body} mt-8`}>
          <EmptyNote
            art="rings"
            title={EMPTY_TITLES[span]}
            hint="放一首歌，听满 5 秒就记下来，这里会印出第一本。"
          />
          <h3 className={sheetStyles.group}>AI 写的一段</h3>
          <div className="max-w-[560px] pb-8">{writingPage}</div>
        </div>
      )}
    </>
  );
}

const EMPTY_TITLES: Record<ReportSpan, string> = {
  all: "还没有听歌记录",
  month: "这个月还没有听歌",
  week: "这周还没有听歌",
};
