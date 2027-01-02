"use client";

import React from "react";
import { Word } from "@/components/paper/SideSheet";
import { useGestureStore } from "@/store/gestureStore";
import { hasOpenPanel } from "@/lib/panels/panelExclusivity";
import { useGestureSettingsStore } from "@/store/gestureSettingsStore";
import { usePanelStore } from "@/store/panelStore";
import type { GestureMode, GesturePosture, GestureStatus } from "@/lib/gesture/types";

interface GestureHUDProps {
  /** 由 GestureController 持有并注入，HUD 只负责挂载节点与样式。 */
  videoRef: React.RefObject<HTMLVideoElement | null>;
  /** 骨骼覆盖层画布（640x480），CSS 显示为 200x150。 */
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  /** 错误卡片上的“重试”由 Controller 实现。 */
  onRetry: () => void;
  /** 打开设置面板由外层编排组件实现，HUD 不直接操作 uiStore。 */
  onOpenSettings: () => void;
}

const STATUS_LABELS: Record<GestureStatus, string> = {
  idle: "未启动",
  loading_assets: "正在加载模型",
  requesting_camera: "正在请求摄像头",
  starting: "正在启动识别",
  running: "运行中",
  paused: "已暂停",
  error: "运行异常",
};

const STATUS_DOT_CLASSES: Record<GestureStatus, string> = {
  idle: "bg-ink/30",
  loading_assets: "bg-warning",
  requesting_camera: "bg-warning",
  starting: "bg-warning",
  running: "bg-success",
  paused: "bg-warning",
  error: "bg-danger",
};

const POSTURE_LABELS: Record<GesturePosture, string> = {
  none: "未识别",
  unknown: "识别中",
  point: "食指指向",
  open_palm: "张开手掌",
  fist: "握拳",
};

const MODE_LABELS: Record<GestureMode, string> = {
  idle: "待机",
  pointer: "指针",
  pinch: "捏合",
  drag: "拖拽",
  palm: "手掌",
  fist: "握拳",
  cooldown: "冷却中",
};

/** 媒体层不可见时的容器：0 尺寸 + 透明，只保证 video/canvas 一直在 DOM 内。 */
const MEDIA_HIDDEN_CLASS =
  "pointer-events-none absolute left-0 top-0 h-0 w-0 overflow-hidden opacity-0";

/**
 * 手势小窗，平时在右上角。侧边纸页打开时让到左边，手机上先藏起来，免得盖住纸页里的开关。
 *
 * 约定：
 * - 根节点始终带 data-gesture-ignore，隔空指针桥会跳过整棵子树，避免光标误点 HUD；
 * - enabled=true 时 video/canvas 必须常驻 DOM（折叠、隐藏 HUD、错误态都只做视觉隐藏），
 *   否则 Controller 持有的 ref 会失效，重试时拿不到节点、摄像头流无人接管；
 * - 错误状态只通过可见中文文案反馈，不写 console、不用 alert。
 */
export const GestureHUD: React.FC<GestureHUDProps> = ({
  videoRef,
  canvasRef,
  onRetry,
  onOpenSettings,
}) => {
  const isPanelOpen = usePanelStore((state) => hasOpenPanel(state.panels));
  const enabled = useGestureSettingsStore((state) => state.enabled);
  const showHud = useGestureSettingsStore((state) => state.showHud);
  const showPreview = useGestureSettingsStore((state) => state.showPreview);
  const showSkeleton = useGestureSettingsStore((state) => state.showSkeleton);
  const showDebugStats = useGestureSettingsStore((state) => state.showDebugStats);
  const hudCollapsed = useGestureSettingsStore((state) => state.hudCollapsed);
  const update = useGestureSettingsStore((state) => state.update);
  const setEnabled = useGestureSettingsStore((state) => state.setEnabled);

  const status = useGestureStore((state) => state.status);
  const error = useGestureStore((state) => state.error);
  const cameraActive = useGestureStore((state) => state.cameraActive);
  const modelReady = useGestureStore((state) => state.modelReady);
  const backend = useGestureStore((state) => state.backend);
  const handPresent = useGestureStore((state) => state.handPresent);
  const posture = useGestureStore((state) => state.posture);
  const mode = useGestureStore((state) => state.mode);
  const fps = useGestureStore((state) => state.fps);
  const dwell = useGestureStore((state) => state.dwell);

  // 关闭总开关后整棵 UI（含媒体层）都不再需要
  if (!enabled) return null;

  const showError = status === "error";
  const previewVisible = showHud && !showError && !hudCollapsed && showPreview;
  const handLabel = handPresent ? "已识别到手" : "未识别到手";
  const statusText = status === "running" ? "运行中，" + handLabel : STATUS_LABELS[status];
  const dwellProgress = Math.round(Math.min(1, Math.max(0, dwell?.progress ?? 0)) * 100);
  const backendLabel = backend === "local" ? "在本机" : backend === "cdn" ? "从网上加载" : "未知";

  const facts = [
    ["速度", `每秒 ${fps} 帧`],
    ["姿势", POSTURE_LABELS[posture]],
    ["动作", MODE_LABELS[mode]],
    ["模型", modelReady ? "已就绪" : "加载中"],
    ["来源", backendLabel],
    ["摄像头", cameraActive ? "已开启" : "未开启"],
  ];

  return (
    <div
      data-gesture-ignore="true"
      className={
        showHud
          ? (isPanelOpen ? "left-4 max-md:invisible " : "right-4 ") +
            "paper pointer-events-auto fixed top-20 z-[9990] w-[264px] select-none border-l-[6px] border-field bg-sheet text-body text-ink shadow-raise"
          : "pointer-events-none hidden"
      }
    >
      {showHud && !showError && (
        <div className="flex items-center gap-3 px-4 py-3">
          <span aria-hidden="true" className={"h-3 w-3 shrink-0 " + STATUS_DOT_CLASSES[status]} />
          <div className="min-w-0 flex-1">
            <b className="block text-subhead">隔空手势</b>
            <span className="block truncate text-soft">{statusText}</span>
          </div>
          <Word onClick={onOpenSettings} aria-label="手势设置">
            设置
          </Word>
          <Word
            onClick={() => update({ hudCollapsed: !hudCollapsed })}
            aria-label={hudCollapsed ? "展开手势小窗" : "收起手势小窗"}
          >
            {hudCollapsed ? "展开" : "收起"}
          </Word>
        </div>
      )}

      {showHud && showError && (
        <div role="alert" className="px-4 py-3">
          <b className="block text-subhead">手势用不了</b>
          <p className="mt-1">{error?.message ?? "手势识别没能启动。"}</p>
          <p className="mt-1 text-soft">
            {error?.hint ?? "请允许使用摄像头，或看看摄像头是不是被别的程序占用了。"}
          </p>
          <div className="mt-3 flex items-center gap-4">
            <button
              type="button"
              onClick={onRetry}
              className="bg-ink px-4 py-2 font-bold text-sheet hover:bg-spot hover:text-spot-on"
            >
              重试
            </button>
            <Word onClick={onOpenSettings}>打开设置</Word>
            <Word onClick={() => setEnabled(false)} aria-label="关闭隔空手势">
              关掉
            </Word>
          </div>
        </div>
      )}

      {/* 媒体层：无论 HUD 是否展开、是否错误、是否显示 HUD，都常驻 DOM */}
      <div className={previewVisible ? "px-4" : MEDIA_HIDDEN_CLASS}>
        <div className="relative w-[200px] overflow-hidden bg-ink/10">
          <video
            ref={videoRef}
            className="h-[150px] w-[200px] object-cover"
            style={{ transform: "scaleX(-1)" }}
            playsInline
            muted
            aria-label="摄像头预览"
          />
          <canvas
            ref={canvasRef}
            width={640}
            height={480}
            aria-hidden="true"
            className={
              showSkeleton && previewVisible
                ? "pointer-events-none absolute left-0 top-0 h-[150px] w-[200px] object-cover"
                : "pointer-events-none absolute left-0 top-0 hidden h-[150px] w-[200px] object-cover"
            }
            style={{ transform: "scaleX(-1)" }}
          />
          {!cameraActive && previewVisible && (
            <div className="absolute inset-0 flex items-center justify-center bg-paper text-soft">
              摄像头还没打开
            </div>
          )}
        </div>
      </div>

      {showHud && !showError && !hudCollapsed && (
        <div className="space-y-3 px-4 pb-4 pt-3">
          <div className="flex items-center gap-4">
            <Word
              onClick={() => update({ showPreview: !showPreview })}
              aria-label={showPreview ? "隐藏摄像头预览" : "显示摄像头预览"}
              aria-pressed={showPreview}
            >
              画面
            </Word>
            <Word
              onClick={() => update({ showSkeleton: !showSkeleton })}
              aria-label={showSkeleton ? "隐藏手部骨骼" : "显示手部骨骼"}
              aria-pressed={showSkeleton}
            >
              骨架
            </Word>
            <Word onClick={() => setEnabled(false)} className="ml-auto" aria-label="关闭隔空手势">
              关掉手势
            </Word>
          </div>

          {dwell && (
            <div>
              <div className="flex justify-between">
                <span>握拳停顿</span>
                <span className="tabular-nums">{dwellProgress}%</span>
              </div>
              <div className="mt-1 h-2 bg-ink/15">
                <div className="h-full bg-spot" style={{ width: dwellProgress + "%" }} />
              </div>
            </div>
          )}

          {showDebugStats && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-line pt-2">
              {facts.map(([label, value]) => (
                <React.Fragment key={label}>
                  <dt className="text-soft">{label}</dt>
                  <dd className="text-right tabular-nums">{value}</dd>
                </React.Fragment>
              ))}
            </dl>
          )}

          <p className="text-soft">Esc 或 G 关掉，C 开关画面，S 开关骨架</p>
        </div>
      )}
    </div>
  );
};
