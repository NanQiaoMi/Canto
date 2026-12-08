"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePanelStore } from "@/store/panelStore";
import { useRecommendationStore } from "@/store/recommendationStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { Button, surfaceClassName } from "@/components/ui/base";
import {
  Activity,
  Sliders,
  Type,
  Volume2,
  VolumeX,
  ChevronRight,
  Disc3,
  Search,
  Hand,
  Keyboard,
  X,
} from "lucide-react";

interface SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenEQ: () => void;
  onOpenVisualSettings?: () => void;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  isOpen,
  onClose,
  onOpenEQ,
  onOpenVisualSettings: _onOpenVisualSettings,
}) => {
  // S6-4: 音量/静音/倍速读 playerStore（audioStore 同名字段仅为兼容投影）
  const volume = usePlayerStore((state) => state.volume);
  const setVolume = usePlayerStore((state) => state.setVolume);
  const playbackRate = usePlayerStore((state) => state.playbackRate);
  const setPlaybackRate = usePlayerStore((state) => state.setPlaybackRate);
  const isMuted = usePlayerStore((state) => state.isMuted);
  const toggleMute = usePlayerStore((state) => state.toggleMute);
  const bassBoost = useAudioStore((state) => state.bassBoost);
  const setBassBoost = useAudioStore((state) => state.setBassBoost);
  const trebleBoost = useAudioStore((state) => state.trebleBoost);
  const setTrebleBoost = useAudioStore((state) => state.setTrebleBoost);
  const vocalEnhance = useAudioStore((state) => state.vocalEnhance);
  const setVocalEnhance = useAudioStore((state) => state.setVocalEnhance);
  const surroundSound = useAudioStore((state) => state.surroundSound);
  const setSurroundSound = useAudioStore((state) => state.setSurroundSound);
  const stereoEnhance = useAudioStore((state) => state.stereoEnhance);
  const setStereoEnhance = useAudioStore((state) => state.setStereoEnhance);

  const openPanel = usePanelStore((state) => state.openPanel);
  const setCurrentView = useUiShellStore((state) => state.setCurrentView);
  const onlineSupplementEnabled = useRecommendationStore(
    (state) => state.onlineSupplementEnabled ?? true
  );
  const setOnlineSupplementEnabled = useRecommendationStore(
    (state) => state.setOnlineSupplementEnabled
  );

  const [fadeInOut, setFadeInOut] = useState(true);
  const [autoPause, setAutoPause] = useState(false);
  const [settingsSearch, setSettingsSearch] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const speedOptions = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];
  const hasSearch = settingsSearch.trim().length > 0;
  const matchesSetting = (keywords: string) =>
    !hasSearch || keywords.toLowerCase().includes(settingsSearch.trim().toLowerCase());

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            className="fixed inset-0 bg-black/50 z-40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />

          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="系统偏好设置"
            initial={{ x: "-100%", opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "-100%", opacity: 0 }}
            transition={{ duration: 0.32, ease: [0.23, 1, 0.32, 1] }}
            className={`${surfaceClassName("float")} fixed top-0 bottom-0 left-0 z-50 w-[340px] max-w-[92vw] rounded-l-none border-l-0 flex flex-col overflow-hidden text-fg`}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-line bg-gradient-to-b from-white/[0.04] to-transparent backdrop-blur-glass shrink-0">
              <h2 className="text-title font-semibold text-fg">系统偏好设置</h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={onClose}
                aria-label="关闭"
                icon={<X className="w-4 h-4" />}
              />
            </div>

            {/* Body */}
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 space-y-5 text-left font-sans antialiased">
              {/* 搜索栏 */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-fg-tertiary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={settingsSearch}
                  onChange={(e) => setSettingsSearch(e.target.value)}
                  placeholder="搜索设置、音效与功能..."
                  aria-label="搜索设置"
                  className="w-full rounded-control border border-line bg-surface-content pl-8 pr-3 py-2 text-body text-fg outline-none placeholder:text-fg-tertiary focus:border-emphasis/60 transition-colors"
                />
              </div>

              {/* 1. 空间与专业工具 */}
              <div
                className={`space-y-2 ${
                  matchesSetting(
                    "tools professional visual abloop lyrics 工具 专业 可视化 循环 歌词 舞台 唱片架"
                  )
                    ? ""
                    : "hidden"
                }`}
              >
                <span className="text-caption font-semibold text-fg-tertiary uppercase tracking-wider px-0.5">
                  空间与工具
                </span>
                <div className="rounded-card bg-surface-content border border-line-strong shadow-raise backdrop-blur-glass divide-y divide-line overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      openPanel("shelf3D");
                    }}
                    className="w-full flex items-center justify-between p-3 hover:bg-white/[0.04] transition-colors text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emphasis/60"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Disc3 className="w-4 h-4 text-info shrink-0" />
                      <div className="min-w-0">
                        <div className="text-body font-medium text-fg">3D 空间唱片架</div>
                        <div className="text-caption text-fg-tertiary">物理惯性旋转浏览</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-fg-tertiary group-hover:text-fg transition-colors shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      setCurrentView("visualization");
                    }}
                    className="w-full flex items-center justify-between p-3 hover:bg-white/[0.04] transition-colors text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emphasis/60"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Activity className="w-4 h-4 text-success shrink-0" />
                      <div className="min-w-0">
                        <div className="text-body font-medium text-fg">全屏可视化</div>
                        <div className="text-caption text-fg-tertiary">3D 粒子流场与歌词</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-fg-tertiary group-hover:text-fg transition-colors shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      openPanel("lyricSettings");
                    }}
                    className="w-full flex items-center justify-between p-3 hover:bg-white/[0.04] transition-colors text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emphasis/60"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Type className="w-4 h-4 text-warning shrink-0" />
                      <div className="min-w-0">
                        <div className="text-body font-medium text-fg">歌词显示样式</div>
                        <div className="text-caption text-fg-tertiary">排版与动效设置</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-fg-tertiary group-hover:text-fg transition-colors shrink-0" />
                  </button>
                </div>
              </div>

              {/* 交互与手势 */}
              <div
                className={
                  "space-y-2 " +
                  (matchesSetting("gesture hand keyboard shortcut 手势 隔空 快捷键 交互")
                    ? ""
                    : "hidden")
                }
              >
                <span className="text-caption font-semibold text-fg-tertiary uppercase tracking-wider px-0.5">
                  交互与手势
                </span>
                <div className="rounded-card bg-surface-content border border-line-strong shadow-raise backdrop-blur-glass divide-y divide-line overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      openPanel("gestureSettings");
                    }}
                    className="w-full flex items-center justify-between p-3 hover:bg-white/[0.04] transition-colors text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emphasis/60"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Hand className="w-4 h-4 text-info shrink-0" />
                      <div className="min-w-0">
                        <div className="text-body font-medium text-fg">隔空手势</div>
                        <div className="text-caption text-fg-tertiary">
                          摄像头识别 · 光标 / 切歌 / 音量 / 播放
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-fg-tertiary group-hover:text-fg transition-colors shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      openPanel("keyboardShortcuts");
                    }}
                    className="w-full flex items-center justify-between p-3 hover:bg-white/[0.04] transition-colors text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emphasis/60"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Keyboard className="w-4 h-4 text-fg-secondary shrink-0" />
                      <div className="min-w-0">
                        <div className="text-body font-medium text-fg">键盘快捷键</div>
                        <div className="text-caption text-fg-tertiary">查看与自定义全局快捷键</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-fg-tertiary group-hover:text-fg transition-colors shrink-0" />
                  </button>
                </div>
              </div>

              {/* 2. 主音量控制 */}
              <div
                className={`space-y-2 ${matchesSetting("volume mute audio 音量 静音") ? "" : "hidden"}`}
              >
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-caption font-semibold text-fg-tertiary uppercase tracking-wider">
                    主音量控制
                  </span>
                  <span className="text-caption font-mono text-fg">
                    {Math.round(volume * 100)}%
                  </span>
                </div>

                <div className="p-3.5 rounded-card bg-surface-content border border-line-strong shadow-raise backdrop-blur-glass flex items-center gap-3">
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={isMuted || volume === 0 ? "取消静音" : "静音"}
                    className="w-7 h-7 rounded-control bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60"
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="w-3.5 h-3.5 text-danger" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 text-fg-secondary" />
                    )}
                  </button>
                  <input
                    type="range"
                    aria-label="主音量"
                    min="0"
                    max="1"
                    step="0.01"
                    value={volume}
                    onChange={(e) => setVolume(parseFloat(e.target.value))}
                    className="flex-1 h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer accent-white"
                  />
                </div>
              </div>

              {/* 3. 播放速度 */}
              <div
                className={`space-y-2 ${matchesSetting("playback speed rate 播放 速度") ? "" : "hidden"}`}
              >
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-caption font-semibold text-fg-tertiary uppercase tracking-wider">
                    播放速度
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-caption font-mono text-fg">
                      {playbackRate.toFixed(2)}x
                    </span>
                    {Math.abs(playbackRate - 1.0) > 0.01 && (
                      <Button variant="secondary" size="sm" onClick={() => setPlaybackRate(1.0)}>
                        恢复原速
                      </Button>
                    )}
                  </div>
                </div>

                <div className="p-3.5 rounded-card bg-surface-content border border-line-strong shadow-raise backdrop-blur-glass space-y-3">
                  <div className="grid grid-cols-6 gap-1">
                    {speedOptions.map((speed) => {
                      const isActive = Math.abs(playbackRate - speed) < 0.01;
                      return (
                        <button
                          key={speed}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => setPlaybackRate(speed)}
                          className={`py-1.5 rounded-control text-caption font-mono transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                            isActive
                              ? "bg-emphasis text-emphasis-contrast font-semibold shadow-glow"
                              : "bg-white/[0.04] text-fg-secondary hover:bg-white/[0.08] hover:text-fg"
                          }`}
                        >
                          {speed}x
                        </button>
                      );
                    })}
                  </div>

                  <input
                    type="range"
                    aria-label="播放速度滑块"
                    min="0.5"
                    max="2"
                    step="0.05"
                    value={playbackRate}
                    onChange={(e) => setPlaybackRate(parseFloat(e.target.value))}
                    className="w-full h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer accent-white"
                  />
                </div>
              </div>

              {/* 4. 音效与均衡器 */}
              <div
                className={`space-y-2 ${
                  matchesSetting("audio effects eq bass treble vocal surround stereo 音效 均衡器")
                    ? ""
                    : "hidden"
                }`}
              >
                <span className="text-caption font-semibold text-fg-tertiary uppercase tracking-wider px-0.5">
                  音效与均衡器
                </span>

                <div className="rounded-card bg-surface-content border border-line-strong shadow-raise backdrop-blur-glass divide-y divide-line overflow-hidden">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenEQ();
                    }}
                    className="w-full flex items-center justify-between p-3 hover:bg-white/[0.04] transition-colors text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emphasis/60"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Sliders className="w-4 h-4 text-warning shrink-0" />
                      <div className="min-w-0">
                        <div className="text-body font-medium text-fg">均衡器 (EQ)</div>
                        <div className="text-caption text-fg-tertiary">10 段图形增益与风格预设</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-fg-tertiary group-hover:text-fg transition-colors shrink-0" />
                  </button>

                  <div className="p-3.5 space-y-3">
                    {[
                      { label: "重低音增强", value: bassBoost, set: setBassBoost },
                      { label: "高音透亮", value: trebleBoost, set: setTrebleBoost },
                      { label: "人声凸显", value: vocalEnhance, set: setVocalEnhance },
                      { label: "空间环绕", value: surroundSound, set: setSurroundSound },
                      { label: "立体声展宽", value: stereoEnhance, set: setStereoEnhance },
                    ].map((effect) => (
                      <div key={effect.label} className="space-y-1">
                        <div className="flex justify-between text-caption">
                          <span className="text-fg-secondary">{effect.label}</span>
                          <span className="text-fg font-mono">{effect.value}%</span>
                        </div>
                        <input
                          type="range"
                          aria-label={effect.label}
                          min="0"
                          max="100"
                          value={effect.value}
                          onChange={(e) => effect.set(parseInt(e.target.value, 10))}
                          className="w-full h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer accent-white"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 5. 播放偏好 */}
              <div className="space-y-2">
                <span className="text-caption font-semibold text-fg-tertiary uppercase tracking-wider px-0.5">
                  播放偏好
                </span>
                <div className="rounded-card bg-surface-content border border-line-strong shadow-raise backdrop-blur-glass divide-y divide-line overflow-hidden">
                  <div className="flex items-center justify-between gap-3 p-3.5">
                    <div className="min-w-0">
                      <div className="text-body font-medium text-fg">切歌淡入淡出</div>
                      <div className="text-caption text-fg-tertiary">平滑过渡曲目音量</div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={fadeInOut}
                      aria-label="切歌淡入淡出"
                      onClick={() => setFadeInOut(!fadeInOut)}
                      className={`w-10 h-6 rounded-full border transition-all relative shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                        fadeInOut
                          ? "border-emerald-400/40 bg-emerald-500/25 shadow-glow"
                          : "border-line bg-white/10"
                      }`}
                    >
                      <motion.span
                        className={`block w-4 h-4 rounded-full absolute top-0.5 ${
                          fadeInOut ? "bg-success" : "bg-fg-secondary"
                        }`}
                        animate={{ left: fadeInOut ? "20px" : "3px" }}
                        transition={{ type: "spring", stiffness: 500, damping: 30 }}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 p-3.5">
                    <div className="min-w-0">
                      <div className="text-body font-medium text-fg">失焦自动暂停</div>
                      <div className="text-caption text-fg-tertiary">切换标签页时暂停播放</div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={autoPause}
                      aria-label="失焦自动暂停"
                      onClick={() => setAutoPause(!autoPause)}
                      className={`w-10 h-6 rounded-full border transition-all relative shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                        autoPause
                          ? "border-emerald-400/40 bg-emerald-500/25 shadow-glow"
                          : "border-line bg-white/10"
                      }`}
                    >
                      <motion.span
                        className={`block w-4 h-4 rounded-full absolute top-0.5 ${
                          autoPause ? "bg-success" : "bg-fg-secondary"
                        }`}
                        animate={{ left: autoPause ? "20px" : "3px" }}
                        transition={{ type: "spring", stiffness: 500, damping: 30 }}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 p-3.5">
                    <div className="min-w-0">
                      <div className="text-body font-medium text-fg">每日推荐在线补充候选</div>
                      <div className="text-caption text-fg-tertiary">
                        本地曲库少于 20 首时，从已配置音源补充同歌手或同专辑曲目
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={onlineSupplementEnabled}
                      aria-label="每日推荐在线补充候选"
                      onClick={() => setOnlineSupplementEnabled(!onlineSupplementEnabled)}
                      className={`w-10 h-6 rounded-full border transition-all relative shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                        onlineSupplementEnabled
                          ? "border-emerald-400/40 bg-emerald-500/25 shadow-glow"
                          : "border-line bg-white/10"
                      }`}
                    >
                      <motion.span
                        className={`block w-4 h-4 rounded-full absolute top-0.5 ${
                          onlineSupplementEnabled ? "bg-success" : "bg-fg-secondary"
                        }`}
                        animate={{ left: onlineSupplementEnabled ? "20px" : "3px" }}
                        transition={{ type: "spring", stiffness: 500, damping: 30 }}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-line shrink-0 flex items-center justify-center gap-2 text-caption text-fg-tertiary">
              <span className="font-medium text-fg-secondary">Canto</span>
              <span>·</span>
              <span className="font-mono">v0.2</span>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
