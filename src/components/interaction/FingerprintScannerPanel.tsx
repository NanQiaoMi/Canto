"use client";

import React, { useState, useCallback } from "react";
import { TextTabs } from "@/components/library/hub/TextTabs";
import {
  BarSlider,
  ProgressLine,
  SideSheet,
  Word,
  sheetStyles,
} from "@/components/paper/SideSheet";
import { useFingerprintStore } from "@/store/fingerprintStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";

const TABS = [
  ["scan", "扫描"],
  ["matches", "重复的歌"],
  ["settings", "设置"],
] as const;

interface FingerprintScannerPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export const FingerprintScannerPanel: React.FC<FingerprintScannerPanelProps> = ({
  isOpen,
  onClose,
}) => {
  const fingerprints = useFingerprintStore((state) => state.fingerprints);
  const isScanning = useFingerprintStore((state) => state.isScanning);
  const scanProgress = useFingerprintStore((state) => state.scanProgress);
  const scannedCount = useFingerprintStore((state) => state.scannedCount);
  const totalCount = useFingerprintStore((state) => state.totalCount);
  const matchThreshold = useFingerprintStore((state) => state.matchThreshold);
  const setScanning = useFingerprintStore((state) => state.setScanning);
  const setScanProgress = useFingerprintStore((state) => state.setScanProgress);
  const setScannedCount = useFingerprintStore((state) => state.setScannedCount);
  const setTotalCount = useFingerprintStore((state) => state.setTotalCount);
  const setMatchThreshold = useFingerprintStore((state) => state.setMatchThreshold);
  const clearFingerprints = useFingerprintStore((state) => state.clearFingerprints);

  const songs = usePlaylistStore(selectSongs);
  const [activeTab, setActiveTab] = useState<"scan" | "matches" | "settings">("scan");

  const startScan = useCallback(() => {
    if (songs.length === 0) return;

    setScanning(true);
    setTotalCount(songs.length);
    setScannedCount(0);
    setScanProgress(0);

    let processed = 0;
    const processNext = () => {
      if (processed >= songs.length) {
        setScanning(false);
        setScanProgress(100);
        return;
      }

      setTimeout(() => {
        processed++;
        setScannedCount(processed);
        setScanProgress(Math.round((processed / songs.length) * 100));
        processNext();
      }, 100);
    };

    processNext();
  }, [songs, setScanning, setTotalCount, setScannedCount, setScanProgress]);

  const fingerprintCount = fingerprints.size;
  const scannedSongs = songs.filter((s) => fingerprints.has(s.id)).length;

  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="音频指纹" width={600}>
      <p className={`${sheetStyles.notice} mt-5`}>
        这个功能还没做好：现在扫描只会把曲库数一遍，不会真的听声音，也找不出重复的歌。想找重复的，先用「专业工具」里的「整理曲库」。
      </p>
      <div className="mb-3 mt-4 shrink-0">
        <TextTabs label="音频指纹" value={activeTab} options={TABS} onChange={setActiveTab} />
      </div>
      <div className={`${sheetStyles.body} custom-scrollbar`}>
        {activeTab === "scan" && (
          <>
            {[
              ["曲库里的歌", songs.length],
              ["有指纹的", fingerprintCount],
              ["扫描过的", scannedSongs],
            ].map(([label, count]) => (
              <div key={label} className={sheetStyles.row}>
                <span className={sheetStyles.text}>{label}</span>
                <b className="text-title tabular-nums">{count}</b>
              </div>
            ))}
            {isScanning ? (
              <ProgressLine
                label={`正在扫描，${scannedCount} / ${totalCount}`}
                percent={scanProgress}
              />
            ) : (
              <button
                type="button"
                onClick={startScan}
                disabled={songs.length === 0}
                className={`${sheetStyles.solid} mt-5 self-start`}
              >
                开始扫描
              </button>
            )}
          </>
        )}
        {activeTab === "matches" && <p className="py-4 text-soft">还没有结果。</p>}
        {activeTab === "settings" && (
          <>
            <BarSlider
              label="多像才算重复"
              min={50}
              max={100}
              value={Math.round(matchThreshold * 100)}
              display={`${Math.round(matchThreshold * 100)}%`}
              onChange={(value) => setMatchThreshold(value / 100)}
            />
            <p className="pb-4 text-soft">越高越严格，越低会多挑出几首可能重复的。</p>
            <div className={sheetStyles.row}>
              <span className={sheetStyles.text}>已存的指纹，{fingerprintCount} 首</span>
              <Word onClick={clearFingerprints} disabled={fingerprintCount === 0}>
                清空
              </Word>
            </div>
          </>
        )}
      </div>
    </SideSheet>
  );
};
