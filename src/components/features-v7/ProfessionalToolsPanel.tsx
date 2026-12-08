"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { usePanelStore } from "@/store/panelStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { useProfessionalModeStore, PROFESSIONAL_FEATURE_INFO } from "@/store/professionalModeStore";
import {
  X,
  Activity,
  Stethoscope,
  ArrowRightLeft,
  Scissors,
  Fingerprint,
  Disc3,
  SlidersHorizontal,
  Bot,
} from "lucide-react";
import { Button, Surface } from "@/components/ui/base";
import { HealthCheckPanel } from "./HealthCheckPanel";

interface ProfessionalToolsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenFormatConverter: () => void;
  onOpenTrackCutter: () => void;
  onOpenFingerprintScanner: () => void;
  onOpenDSDConverter: () => void;
  onOpenCrossfadeMixer: () => void;
  onOpenLibraryHealth: () => void;
}

type ToolSection =
  | "overview"
  | "health-check"
  | "format-converter"
  | "cue-cutter"
  | "fingerprint"
  | "ai-settings"
  | "dsd-converter"
  | "crossfade-mixer";

export function ProfessionalToolsPanel({
  isOpen,
  onClose,
  onOpenFormatConverter,
  onOpenTrackCutter,
  onOpenFingerprintScanner,
  onOpenDSDConverter,
  onOpenCrossfadeMixer,
  onOpenLibraryHealth,
}: ProfessionalToolsPanelProps) {
  const _currentView = useUiShellStore((state) => state.currentView);
  const openUIPanel = usePanelStore((state) => state.openPanel);
  const isProfessionalMode = useProfessionalModeStore((state) => state.isProfessionalMode);
  const enabledFeatures = useProfessionalModeStore((state) => state.enabledFeatures);
  const isFeatureEnabled = useProfessionalModeStore((state) => state.isFeatureEnabled);
  const [showHealthCheck, setShowHealthCheck] = useState(false);

  const tools = [
    {
      id: "health-check" as ToolSection,
      name: "健康检查",
      icon: <Stethoscope className="h-5 w-5 text-fg-secondary" />,
      description: "扫描音乐库问题并自动修复，保障数据完整性。",
      enabled: isFeatureEnabled("health-check"),
      action: () => {
        onClose();
        onOpenLibraryHealth();
      },
      colSpan: 2,
    },
    {
      id: "format-converter" as ToolSection,
      name: "格式转换",
      icon: <ArrowRightLeft className="h-5 w-5 text-fg-secondary" />,
      description: "无损音频格式转换",
      enabled: isFeatureEnabled("format-converter"),
      action: () => {
        onClose();
        onOpenFormatConverter();
      },
      colSpan: 1,
    },
    {
      id: "cue-cutter" as ToolSection,
      name: "CUE 切割",
      icon: <Scissors className="h-5 w-5 text-fg-secondary" />,
      description: "整轨音频按 CUE 自动拆分",
      enabled: isFeatureEnabled("cue-cutter"),
      action: () => {
        onClose();
        onOpenTrackCutter();
      },
      colSpan: 1,
    },
    {
      id: "fingerprint" as ToolSection,
      name: "音频指纹",
      icon: <Fingerprint className="h-5 w-5 text-fg-secondary" />,
      description: "本地声学指纹识别",
      enabled: isFeatureEnabled("fingerprint"),
      action: () => {
        onClose();
        onOpenFingerprintScanner();
      },
      colSpan: 1,
    },
    {
      id: "dsd-converter" as ToolSection,
      name: "DSD 转换",
      icon: <Disc3 className="h-5 w-5 text-fg-secondary" />,
      description: "DSD 音频格式解码与转换",
      enabled: true,
      action: () => {
        onClose();
        onOpenDSDConverter();
      },
      colSpan: 1,
    },
    {
      id: "crossfade-mixer" as ToolSection,
      name: "淡入淡出",
      icon: <SlidersHorizontal className="h-5 w-5 text-fg-secondary" />,
      description: "曲目过渡与交叉淡入设置",
      enabled: true,
      action: () => {
        onClose();
        onOpenCrossfadeMixer();
      },
      colSpan: 1,
    },
    {
      id: "ai-settings" as ToolSection,
      name: "AI 设置",
      icon: <Bot className="h-5 w-5 text-fg-secondary" />,
      description: "AI 模型与本地接口设置",
      enabled: true,
      action: () => {
        onClose();
        openUIPanel("aiSettings");
      },
      colSpan: 1,
    },
  ];

  if (!isOpen) return null;

  if (showHealthCheck) {
    return <HealthCheckPanel isOpen={showHealthCheck} onClose={() => setShowHealthCheck(false)} />;
  }

  // Animation variants (transform / opacity only)
  const containerVariants = {
    hidden: { opacity: 0, scale: 0.96 },
    visible: {
      opacity: 1,
      scale: 1,
      transition: {
        type: "spring" as const,
        damping: 30,
        stiffness: 400,
        staggerChildren: 0.04,
        delayChildren: 0.04,
      },
    },
    exit: {
      opacity: 0,
      scale: 0.96,
      transition: { duration: 0.2, ease: "easeOut" as const },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 12 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { type: "spring" as const, damping: 26, stiffness: 380 },
    },
  };

  return (
    <AnimatePresence>
      <div className="pointer-events-none fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
        {/* Background Overlay */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="pointer-events-auto absolute inset-0 bg-black/60"
          onClick={onClose}
        />

        {/* Main Panel */}
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="pointer-events-auto relative flex max-h-[90vh] w-full max-w-4xl flex-col"
        >
          <Surface
            level="float"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pro-tools-title"
            className="flex max-h-[90vh] flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-line px-6 py-5">
              <div className="flex items-baseline gap-3">
                <div>
                  <h2 id="pro-tools-title" className="text-title font-semibold text-fg">
                    专业工具
                  </h2>
                  <p className="mt-0.5 text-caption text-fg-tertiary">音频处理与曲库维护</p>
                </div>
                {!isProfessionalMode && (
                  <span className="text-caption font-medium text-warning">未启用</span>
                )}
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={onClose}
                aria-label="关闭"
                icon={<X className="h-4 w-4" />}
                className="h-8 w-8 px-0"
              />
            </div>

            {/* Content Area */}
            <div className="custom-scrollbar flex-1 overflow-y-auto p-6">
              {!isProfessionalMode ? (
                <div className="flex h-64 flex-col items-center justify-center text-center">
                  <Activity className="mb-4 h-8 w-8 text-fg-tertiary" />
                  <h3 className="mb-2 text-subhead font-semibold text-fg">专业模式未启用</h3>
                  <p className="max-w-sm text-body text-fg-secondary">
                    在系统设置中开启专业模式后，可使用以下音频处理与曲库维护工具。
                  </p>
                </div>
              ) : (
                <div className="flex flex-col gap-6">
                  {/* Tools Grid */}
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    {tools.map((tool) => (
                      <motion.button
                        key={tool.id}
                        type="button"
                        variants={itemVariants}
                        onClick={tool.action}
                        disabled={!tool.enabled}
                        className={`flex flex-col justify-between rounded-card border border-line bg-surface-content p-5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emphasis/60 ${
                          tool.colSpan === 2 ? "md:col-span-2" : "col-span-1"
                        } ${
                          tool.enabled
                            ? "hover:border-white/20 hover:shadow-raise"
                            : "cursor-not-allowed opacity-45"
                        }`}
                      >
                        <div className="mb-4 flex items-center justify-between">
                          <span aria-hidden="true">{tool.icon}</span>
                          {!tool.enabled && (
                            <span className="text-caption text-fg-tertiary">未启用</span>
                          )}
                        </div>
                        <div>
                          <h3 className="mb-1 text-subhead font-semibold text-fg">{tool.name}</h3>
                          <p className="text-body text-fg-secondary">{tool.description}</p>
                        </div>
                      </motion.button>
                    ))}
                  </div>

                  {/* Enabled Features List */}
                  <Surface
                    level="content"
                    className="flex flex-col justify-between gap-4 border border-line p-4 sm:flex-row sm:items-center"
                  >
                    <span className="text-caption font-medium text-fg-tertiary">已启用功能</span>
                    <div className="flex flex-wrap justify-end gap-2">
                      {Array.from(enabledFeatures).map((feature) => {
                        const info = PROFESSIONAL_FEATURE_INFO[feature];
                        return (
                          <span
                            key={feature}
                            className="flex items-center gap-1.5 rounded-control border border-line bg-surface-base px-3 py-1 text-caption text-fg-secondary"
                          >
                            <span className="text-fg-tertiary">{info.icon}</span> {info.name}
                          </span>
                        );
                      })}
                    </div>
                  </Surface>
                </div>
              )}
            </div>
          </Surface>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
