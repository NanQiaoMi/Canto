"use client";

import { useCallback, useRef, useEffect, useState, useMemo } from "react";
import type { CSSProperties } from "react";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "framer-motion";

import { useThemeStore } from "@/store/themeStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { useShownView } from "@/hooks/useShownView";
import { usePlayerStore } from "@/store/playerStore";
import { useAudioStore } from "@/store/audioStore";
import { getVisualizationSnapshot } from "@/store/actions/visualizationActions";
import { getPlaybackClockSnapshot } from "@/lib/playback/playbackClock";
import {
  useVisualizationStore,
  VisualizationEffect,
  EffectSettings,
} from "@/store/visualizationStore";
import { useStatsAchievementsStore } from "@/store/statsAchievementsStore";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
import { featureFlags } from "@/lib/perf/featureFlags";
import { cancelRaf, requestRaf } from "@/lib/perf/rafScheduler";
import {
  visualRuntime,
  type VisualFrameHandle,
  type VisualQualityProfile,
} from "@/runtime/visualRuntime";
import { CoverImage } from "@/components/shared/ui/CoverImage";
import { analyserHub } from "@/lib/audio/AnalyserHub";
const RecordingPanel = dynamic(
  () => import("@/components/features-v7/RecordingPanel").then((m) => m.RecordingPanel),
  { ssr: false }
);
const VisualizationSettingsPanel = dynamic(
  () => import("./VisualizationSettingsPanel").then((m) => m.VisualizationSettingsPanel),
  { ssr: false }
);
// 进度条订阅 currentTime / duration / bufferedRanges，单独加载成子树：
// 播放中的时间刷新只重渲染这一小块，不再牵动画布与整块控制层。
import { effectBeside } from "@/lib/visualization/effects";
import { followFinger } from "@/lib/touch/followFinger";
import { isAnyPanelOpen } from "@/store/actions/shellActions";
import { StageControls } from "./StageControls";
import * as Effects from "./effects";
import { resolveEffectPlugin } from "./effectPlugins";
import { resizeParticlePool, type EffectParticle } from "./particlePool";
import type { EffectFrame, EffectPlugin } from "@/runtime/effectPlugin";

// 画布按设备像素比渲染，消除高分屏上文字与粒子的模糊；上限 2 是为了不让 4K 屏的
// 填充面积成倍增长（与 Shelf3DView、V8 渲染引擎的上限一致）
const MAX_RENDER_DPR = 2;

// 效果之间交叉淡化的时长。切换瞬间把上一效果的最后一帧抓下来，再按这个时长淡出，
// 避免两个效果之间直接硬切
const EFFECT_SWITCH_FADE_MS = 450;

/** 划过这么远，或者甩得够快，就换一种画面 */
const SWIPE_PX = 60;
const SWIPE_SPEED = 0.5;

/** 封面单独叠在画布上面的几种 */
const COVER_EFFECTS: readonly VisualizationEffect[] = [
  "spatialMesh",
  "organicFluid",
  "vinylGroove",
];

export function makeCanvasStyle(
  currentEffect: VisualizationEffect,
  effectSettings: EffectSettings
): CSSProperties {
  if (currentEffect === "spatialMesh") {
    const blurVal = Math.min(effectSettings.spatialMesh.blurIntensity, 80);
    return {
      filter: `blur(${blurVal}px) saturate(1.8) contrast(1.1)`,
      transform: "translateZ(0)",
      willChange: "filter",
    };
  }
  if (currentEffect === "organicFluid") {
    return {
      filter: `saturate(1.3) contrast(1.25) brightness(0.8) drop-shadow(0 0 40px rgba(0, 100, 255, 0.15))`,
      transform: "translateZ(0)",
      willChange: "filter",
    };
  }
  if (currentEffect === "auroraWave") {
    return { filter: `saturate(1.2) contrast(1.1)`, transform: "translateZ(0)" };
  }
  if (currentEffect === "nebulaField") {
    return { filter: `saturate(1.3) brightness(1.1)`, transform: "translateZ(0)" };
  }
  if (currentEffect === "vinylGroove") {
    return {
      filter: `saturate(1.4) contrast(1.15) brightness(1.05) drop-shadow(0 0 40px rgba(100, 150, 255, 0.15))`,
      transform: "translateZ(0)",
      willChange: "filter",
    };
  }
  if (currentEffect === "spectrumRing") {
    return {
      filter: `saturate(1.4) contrast(1.1) brightness(1.1) drop-shadow(0 0 30px rgba(255, 255, 255, 0.05))`,
      transform: "translateZ(0)",
      willChange: "filter",
    };
  }
  if (currentEffect === "cinematicSilkAurora") {
    return {
      transform: "translateZ(0)",
    };
  }
  return { transform: "translateZ(0)" };
}

export function useVisualizationCanvasStyle(
  currentEffect: VisualizationEffect,
  effectSettings: EffectSettings
): CSSProperties {
  return useMemo(
    () => makeCanvasStyle(currentEffect, effectSettings),
    [currentEffect, effectSettings]
  );
}

export function VisualizationView() {
  // 顶层只订阅"变了才值得整块重画"的字段：视图/主题/全屏/当前效果/歌曲身份。
  // currentTime、duration、bufferedRanges 属于 4Hz 级高频刷新，已下沉到
  // VisualizationProgressContainer；它们若留在这里，一次 timeupdate 就会重渲染
  // 画布、14 个效果按钮与页眉页脚。
  // 纸面收成圆时这里先保持全黑，收完才开始画，不和切换抢显卡
  const { view: shownView, isArriving = false } = useShownView();
  const currentView = isArriving ? null : shownView;
  const setCurrentView = useUiShellStore((state) => state.setCurrentView);
  const isTransitioning = useUiShellStore((state) => state.isTransitioning);
  const themeColors = useThemeStore((state) => state.themeColors);
  const isFullscreen = useUiShellStore((state) => state.fullscreenSurface === "panel");
  const toggleFullscreen = useUiShellStore((state) => state.toggleFullscreen);
  const currentSong = usePlayerStore((state) => state.currentSong);
  const currentEffect = useVisualizationStore((state) => state.currentEffect);
  const setCurrentEffect = useVisualizationStore((state) => state.setCurrentEffect);
  const effectSettings = useVisualizationStore((state) => state.effectSettings);
  const setAudioCurrentTime = useAudioStore((state) => state.setCurrentTime);
  const setAudioDuration = useAudioStore((state) => state.setDuration);
  const reportProToolsUsage = useStatsAchievementsStore((state) => state.reportProToolsUsage);
  const { audioRef } = useAudioPlayer();
  const [showSettings, setShowSettings] = useState(false);
  const [showRecording, setShowRecording] = useState(false);
  const [frameSize, setFrameSize] = useState("");

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const dataArrayRef = useRef<Uint8Array | null>(null);
  // S5-5：粒子对象池与"当前生效数组"分离：resize 复用池，效果切换只把
  // 生效数组指向空的常驻数组，不再新建 1000 个粒子对象/新数组。
  const particlePoolRef = useRef<EffectParticle[]>([]);
  const idleParticlesRef = useRef<EffectParticle[]>([]);
  const particlesRef = useRef<EffectParticle[]>([]);
  const nebulaStarsRef = useRef<unknown[]>([]);
  const spectrumStarsRef = useRef<unknown[]>([]);
  const matrixDropsRef = useRef<number[]>([]);
  const timeRef = useRef<number>(0);
  const smoothDataRef = useRef<Float32Array>(new Float32Array(128));
  const smoothBassRef = useRef(0);
  const smoothMidRef = useRef(0);
  const smoothTrebleRef = useRef(0);
  const bokehRef = useRef<unknown[]>([]);
  const shockwavesRef = useRef<unknown[]>([]);
  const albumArtRef = useRef<HTMLDivElement | null>(null);
  const lastEffectRef = useRef<string | null>(null);
  // 效果切换的交叉淡化：离屏画布保存上一效果的最后一帧，以及淡化的起始时间戳
  const effectFadeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const effectFadeStartRef = useRef<number | null>(null);
  // 视口尺寸以 CSS 像素为准，画布后备存储按 dpr 放大；效果绘制坐标始终是 CSS 像素
  const viewportRef = useRef({ w: 0, h: 0, dpr: 1 });
  // 当前画布已应用的画质档位；档位变化时按新的 effectScale 重建粒子池
  const renderedQualityRef = useRef<string | null>(null);
  // S5-4：已迁移效果由插件绘制；null 表示当前效果未迁移或插件 flag off（走旧 switch）
  const activePluginRef = useRef<EffectPlugin | null>(null);

  // S5-5：refs 外壳、主题、utils 与 EffectFrame 整个生命周期只创建一次。
  // 效果实现只允许同步解构读取，不得缓存 frame 做跨帧比较。
  const effectRefsRef = useRef<EffectFrame["refs"] | null>(null);
  const effectFrameRef = useRef<EffectFrame | null>(null);

  // S6-8a：原生全屏状态由 uiShellStore 的唯一 fullscreenchange 监听维护，
  // 这里不再重复监听/写入（旧实现同时写 uiShellStore 与 useVisualizationStore 两份）。

  const pickEffect = useCallback(
    (effect: VisualizationEffect) => {
      setCurrentEffect(effect);
      reportProToolsUsage("visualizer_config");
    },
    [reportProToolsUsage, setCurrentEffect]
  );
  const openRecording = useCallback(() => {
    const canvas = canvasRef.current;
    if (canvas) setFrameSize(`${canvas.width} × ${canvas.height}`);
    setShowRecording(true);
  }, []);
  const closeStage = useCallback(() => setCurrentView("player"), [setCurrentView]);

  // Esc 回播放页；开着纸时先收纸，由那张纸自己处理。
  // 捕获阶段截住，否则全局快捷键会在同一下里再从播放页退回首页
  const hasSheet = showSettings || showRecording;
  useEffect(() => {
    if (currentView !== "visualization" || hasSheet) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || isAnyPanelOpen()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closeStage();
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [currentView, hasSheet, closeStage]);

  // 手指在画面上横着划，换前后一种
  useEffect(() => {
    const stage = containerRef.current;
    if (currentView !== "visualization" || !stage) return;
    return followFinger(stage, {
      way: (target) =>
        target.closest("[data-stage-controls] :is(button, input, [role=radiogroup]), [role=dialog]")
          ? null
          : "sideways",
      onMove: () => undefined,
      onEnd: (offset, speed) => {
        if (Math.abs(offset) < SWIPE_PX && Math.abs(speed) < SWIPE_SPEED) return;
        pickEffect(effectBeside(getVisualizationSnapshot().currentEffect, offset < 0 ? 1 : -1));
      },
    });
  }, [currentView, pickEffect]);

  useEffect(() => {
    if (currentView !== "visualization") return;

    // 效果契约是 128 个频段（历史来自 fftSize=256）。AnalyserHub 固定 2048，
    // 每帧把 1024 个 bin 按 8:1 平均成 128 段，频段映射与旧版保持一致。
    // 还没有音频分析器时这份零值频谱也让效果照常渲染待机画面。
    if (!dataArrayRef.current) {
      dataArrayRef.current = new Uint8Array(128);
    }

    return () => {
      if (animationFrameRef.current) {
        cancelRaf(animationFrameRef.current);
      }
    };
  }, [currentView]);

  const vizTargetHues = useRef({ primary: 280, secondary: 320, accent: 150 });
  const vizActiveHues = useRef({ primary: 280, secondary: 320, accent: 150 });

  // 1. Decoupled Hue Target Calculation
  useEffect(() => {
    const rgbToHue = (rgbStr: string) => {
      if (!rgbStr) return 280;
      const match = rgbStr.match(/\d+/g);
      if (!match) return 280;
      const r = parseInt(match[0]) / 255,
        g = parseInt(match[1]) / 255,
        b = parseInt(match[2]) / 255;
      const max = Math.max(r, g, b),
        min = Math.min(r, g, b);
      let h = 0;
      if (max !== min) {
        const d = max - min;
        if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
        else if (max === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        h /= 6;
      }
      return h * 360;
    };

    const p = themeColors ? rgbToHue(themeColors.primary) : 280;
    const s = themeColors ? rgbToHue(themeColors.secondary) : (p + 40) % 360;
    const a = themeColors ? rgbToHue(themeColors.accent) : (p + 180) % 360;

    vizTargetHues.current = { primary: p, secondary: s, accent: a };
  }, [themeColors]);

  useEffect(() => {
    if (currentView !== "visualization" || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d", { alpha: false }); // optimize for opaque background
    if (!ctx) return;

    // S5-5：refs 外壳只建一次；所有 ref 对象在组件生命周期内保持不变。
    if (!effectRefsRef.current) {
      effectRefsRef.current = {
        particles: particlesRef,
        nebulaStars: nebulaStarsRef,
        spectrumStars: spectrumStarsRef,
        matrixDrops: matrixDropsRef,
        smoothBass: smoothBassRef,
        smoothMid: smoothMidRef,
        smoothTreble: smoothTrebleRef,
        bokeh: bokehRef,
        shockwaves: shockwavesRef,
      };
    }
    const effectRefs = effectRefsRef.current;
    // 卸载清理用局部引用，避免 cleanup 里再读 ref.current（react-hooks 告警）。
    const idleParticles = idleParticlesRef.current;
    const nebulaStars = nebulaStarsRef.current;
    const spectrumStars = spectrumStarsRef.current;
    const matrixDrops = matrixDropsRef.current;
    const bokeh = bokehRef.current;
    const shockwaves = shockwavesRef.current;

    // 画质档位由 runtime 统一裁决；tier 变化经 onQualityChange 推送，普通 resize 读取当前值。
    const resize = (nextQuality?: VisualQualityProfile) => {
      const quality = featureFlags.visualRuntime
        ? (nextQuality ?? visualRuntime.getQuality())
        : null;
      const dprCap = quality?.dprCap ?? MAX_RENDER_DPR;
      const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, dprCap));

      // 以画布元素自身的渲染尺寸为准。window.innerWidth/Height 与元素实际占位并不总是一致
      // （滚动条、缩放、容器尺寸变化等），用错会导致后备存储与显示比例不符而画面变形。
      const w = Math.max(1, canvas.clientWidth || window.innerWidth);
      const h = Math.max(1, canvas.clientHeight || window.innerHeight);
      const backingWidth = Math.max(1, Math.round(w * dpr));
      const backingHeight = Math.max(1, Math.round(h * dpr));
      const qualityTier = quality?.tier ?? "legacy";
      const qualityChanged = renderedQualityRef.current !== qualityTier;

      // 尺寸没变就不要重设后备存储（会清空画布造成闪烁）；画质档位变化时
      // 仍按新的 effectScale 重建粒子池。
      if (canvas.width === backingWidth && canvas.height === backingHeight && !qualityChanged) {
        return;
      }

      viewportRef.current = { w, h, dpr };
      if (canvas.width !== backingWidth || canvas.height !== backingHeight) {
        canvas.width = backingWidth;
        canvas.height = backingHeight;
      }
      renderedQualityRef.current = qualityTier;
      initParticles(w, h, quality?.effectScale ?? 1);
      // S5-4：插件按新尺寸/DPR 重建自持资源；未迁移效果没有活动插件，调用为空操作
      activePluginRef.current?.resize(w, h, dpr);
    };

    const initParticles = (_w: number, _h: number, effectScale = 1) => {
      const count = Math.max(120, Math.round(1000 * effectScale));
      particlesRef.current = resizeParticlePool(particlePoolRef.current, count);
    };

    const handleWindowResize = () => resize();
    resize();
    window.addEventListener("resize", handleWindowResize);

    // 容器尺寸可能在窗口尺寸不变的情况下改变（布局调整、面板开合、系统缩放等），
    // 只监听 window 的 resize 会漏掉这些情况，让后备存储停在旧尺寸而导致画面变形
    const resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => resize()) : null;
    resizeObserver?.observe(canvas);

    // S5-5：EffectFrame/EffectContext 整个组件生命周期只创建一次；每帧只写字段。
    // theme/utils/refs 同为稳定对象，插件侧也直接复用（不再每帧 new）。
    if (!effectFrameRef.current) {
      const initial = viewportRef.current;
      effectFrameRef.current = {
        ctx,
        width: initial.w,
        height: initial.h,
        data: dataArrayRef.current ?? new Uint8Array(0),
        params: {},
        time: 0,
        musicTime: 0,
        refs: effectRefs,
        theme: { primary: 0, secondary: 0, accent: 0 },
        utils: { getThemeBaseHue: () => vizActiveHues.current.primary },
        canvas,
        dpr: initial.dpr,
        quality: visualRuntime.getQuality(),
        dt: 1000 / 60,
      };
    }
    const effectFrame = effectFrameRef.current;

    const _lerpHue = (current: number, target: number, factor: number) => {
      let diff = target - current;
      while (diff > 180) diff -= 360;
      while (diff < -180) diff += 360;
      return (current + diff * factor + 360) % 360;
    };

    const draw = (timestamp: number) => {
      const previousTime = timeRef.current;
      timeRef.current = timestamp;
      // 帧间隔：首帧按 60fps 兜底，钳到 50ms 与 runtime 的 MAX_DELTA_MS 对齐
      const dt = previousTime > 0 ? Math.min(50, timestamp - previousTime) : 1000 / 60;

      const state = getVisualizationSnapshot();
      const currentEff = state.currentEffect;
      const settings = state.effectSettings;

      // 切换效果时彻底清理粒子池与引用，避免跨效果数据结构冲突
      if (lastEffectRef.current !== currentEff) {
        // 先把上一效果的最后一帧抓进离屏画布（此刻画布上还是旧效果，尚未被清屏覆盖），
        // 之后按 EFFECT_SWITCH_FADE_MS 把它淡出叠在新效果上，避免硬切。
        if (lastEffectRef.current !== null) {
          if (!effectFadeCanvasRef.current) {
            effectFadeCanvasRef.current = document.createElement("canvas");
          }
          const fadeCanvas = effectFadeCanvasRef.current;
          if (fadeCanvas.width !== canvas.width || fadeCanvas.height !== canvas.height) {
            fadeCanvas.width = canvas.width;
            fadeCanvas.height = canvas.height;
          }
          const fadeCtx = fadeCanvas.getContext("2d");
          if (fadeCtx) {
            // 用单位变换 1:1 拷贝设备像素，不能带上本帧的 dpr 缩放
            fadeCtx.setTransform(1, 0, 0, 1, 0, 0);
            fadeCtx.clearRect(0, 0, fadeCanvas.width, fadeCanvas.height);
            fadeCtx.drawImage(canvas, 0, 0);
            effectFadeStartRef.current = timestamp;
          }
        }

        lastEffectRef.current = currentEff;
        // S5-5：数组原地清空（保留 ref 外壳与数组本身），下一帧由各效果按需填充。
        particlesRef.current = idleParticlesRef.current;
        particlesRef.current.length = 0;
        nebulaStarsRef.current.length = 0;
        spectrumStarsRef.current.length = 0;
        matrixDropsRef.current.length = 0;
        bokehRef.current.length = 0;
        shockwavesRef.current.length = 0;
      }

      const data = dataArrayRef.current;
      if (data) {
        // 共享帧缓冲只读；8:1 平均后写进本组件的 128 段复用缓冲，不产生新数组。
        const source = analyserHub.readFrame().frequency;
        if (source.length > 0) {
          const ratio = source.length / data.length;
          for (let i = 0; i < data.length; i += 1) {
            const start = Math.floor(i * ratio);
            const end = Math.min(source.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
            let sum = 0;
            for (let j = start; j < end; j += 1) sum += source[j];
            data[i] = Math.round(sum / (end - start));
          }
        }

        const albumScale = 1 + ((data[2] || 0) / 255) * 0.08;
        if (albumArtRef.current) {
          albumArtRef.current.style.transform = `scale(${albumScale})`;
        }

        // Smooth data for visualization
        const smooth = smoothDataRef.current;
        const len = Math.min(data.length, smooth.length);
        for (let i = 0; i < len; i++) {
          smooth[i] = smooth[i] * 0.7 + (data[i] / 255) * 0.3;
        }
      }

      // Smooth Hue Transitions
      const target = vizTargetHues.current;
      const active = vizActiveHues.current;

      const lerpHueInternal = (curr: number, tar: number, factor: number) => {
        let diff = tar - curr;
        while (diff > 180) diff -= 360;
        while (diff < -180) diff += 360;
        return (curr + diff * factor + 360) % 360;
      };

      active.primary = lerpHueInternal(active.primary, target.primary, 0.05);
      active.secondary = lerpHueInternal(active.secondary, target.secondary, 0.05);
      active.accent = lerpHueInternal(active.accent, target.accent, 0.05);

      // 不再要求频谱缓冲必须存在：没有音频时用零值频谱继续绘制待机画面，
      // 否则整块绘制被跳过、画布保持空白，看起来像出错
      const frameData = dataArrayRef.current;
      if (ctx && frameData) {
        const { w: cssWidth, h: cssHeight, dpr } = viewportRef.current;

        // S5-4：已迁移效果取插件绘制；未迁移 / flag off 时 resolve 返回 null，继续走旧 switch。
        // 只在实例变化时 init/dispose，逐帧成本只有一次 Map 查询。
        const plugin = resolveEffectPlugin(currentEff);
        if (plugin !== activePluginRef.current) {
          activePluginRef.current?.dispose();
          activePluginRef.current = plugin;
          plugin?.init({ width: cssWidth, height: cssHeight, dpr });
        }

        // S5-5：复用同一个 EffectFrame，只刷新字段；refs/theme/utils 引用保持不变。
        effectFrame.ctx = ctx;
        effectFrame.width = cssWidth;
        effectFrame.height = cssHeight;
        effectFrame.data = frameData;
        effectFrame.time = timestamp;
        // 每帧直接读 store：4Hz 的 currentTime 更新不再经过 React 渲染，
        // 也避免了"订阅 → 渲染 → effect 写 ref"这条链
        effectFrame.musicTime = getPlaybackClockSnapshot().currentTime;
        effectFrame.params = settings[currentEff] || settings.spatialMesh;
        effectFrame.theme.primary = active.primary;
        effectFrame.theme.secondary = active.secondary;
        effectFrame.theme.accent = active.accent;
        effectFrame.canvas = canvas;
        effectFrame.dpr = dpr;
        effectFrame.quality = visualRuntime.getQuality();
        effectFrame.dt = dt;
        const effectCtx = effectFrame;

        // --- SAFETY RESET: Ensure each effect starts with a clean slate ---
        // 保留 dpr 缩放，使效果使用的 CSS 像素坐标落到高分辨率后备存储上
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1.0;
        ctx.setLineDash([]);
        ctx.shadowBlur = 0;
        ctx.filter = "none";

        // Clear background for non-matrix effects (Matrix handles its own clear)
        if (currentEff !== "cyberMatrix") {
          ctx.fillStyle = "rgba(0, 0, 0, 0.15)";
          ctx.fillRect(0, 0, cssWidth, cssHeight);
        }

        // Call the appropriate effect

        // S5-4：插件优先；未迁移效果继续走旧 switch（每迁移一个效果少一个 case）
        if (activePluginRef.current) {
          activePluginRef.current.draw(effectCtx);
        } else {
          switch (currentEff) {
            case "cinematicOrientalInk":
              Effects.drawCinematicOrientalInk(effectCtx);
              break;
            case "spatialMesh":
              Effects.drawSpatialMesh(effectCtx);
              break;
            case "cyberpunkParticles":
              Effects.drawCyberpunkParticles(effectCtx);
              break;
            case "organicFluid":
              Effects.drawOrganicFluid(effectCtx);
              break;
            case "auroraWave":
              Effects.drawAuroraWave(effectCtx);
              break;
            case "spectrumRing":
              Effects.drawSpectrumRing(effectCtx);
              break;
            case "nebulaField":
              Effects.drawNebulaField(effectCtx);
              break;
            case "vinylGroove":
              Effects.drawVinylGroove(effectCtx);
              break;
            case "cyberMatrix":
              Effects.drawCyberMatrix(effectCtx);
              break;
            case "gravitationalField":
              Effects.drawGravitationalField(effectCtx);
              break;
            case "prismPulse":
              Effects.drawPrismPulse(effectCtx);
              break;
            case "cinematicSilkAurora":
              Effects.drawCinematicSilkAurora(effectCtx);
              break;
            case "orientalLandscape":
              Effects.drawOrientalLandscape(effectCtx);
              break;
            case "cinematicLyricDrift":
              Effects.drawCinematicLyricDrift(effectCtx);
              break;

            default:
              Effects.drawSpatialMesh(effectCtx);
          }
        }

        // 效果切换的交叉淡化：把上一效果的最后一帧按进度淡出、叠在新效果之上。
        // 放在特效绘制之后，所以是"旧帧盖在新画面上方逐渐消失"，而不是先黑一下再出现
        const fadeStart = effectFadeStartRef.current;
        if (fadeStart !== null && effectFadeCanvasRef.current) {
          const elapsed = timestamp - fadeStart;
          if (elapsed >= EFFECT_SWITCH_FADE_MS) {
            effectFadeStartRef.current = null;
          } else {
            ctx.save();
            // 单位变换：离屏画布已是设备像素尺寸，直接 1:1 覆盖
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.globalAlpha = Math.max(0, 1 - elapsed / EFFECT_SWITCH_FADE_MS);
            ctx.drawImage(effectFadeCanvasRef.current, 0, 0);
            ctx.restore();
          }
        }
      }
    };

    // S5-2：flag on 时排帧权只属于 visualRuntime（全仓共享单循环），组件不再自建
    // rAF 循环，也不再监听 visibilitychange（隐藏/恢复由 runtime 统一处理）；
    // 回到前台时同步音频时钟由 useAudioPlayer 的 handleVisiblePlaybackResync 负责。
    // flag off 保留一版旧路径，便于一键回滚。
    let subscription: VisualFrameHandle | null = null;
    let legacyVisibilityHandler: (() => void) | null = null;
    // 档位变化不再逐帧轮询：runtime 推送新 profile 时只重建一次后备存储与粒子池。
    const unsubscribeQuality = featureFlags.visualRuntime
      ? visualRuntime.onQualityChange((next) => resize(next))
      : null;

    if (featureFlags.visualRuntime) {
      subscription = visualRuntime.subscribe("visualization", draw);
    } else {
      const legacyLoop = (timestamp: number) => {
        draw(timestamp);
        animationFrameRef.current =
          document.visibilityState === "visible" ? requestRaf(legacyLoop) : null;
      };

      legacyVisibilityHandler = () => {
        if (document.visibilityState === "visible") {
          // 旧路径保留原来的可见性补写；flag on 时这一步由 useAudioPlayer 统一完成
          const activeAudio = audioRef.current;
          if (
            activeAudio &&
            Number.isFinite(activeAudio.currentTime) &&
            activeAudio.currentTime >= 0
          ) {
            setAudioCurrentTime(activeAudio.currentTime);
          }
          if (activeAudio && Number.isFinite(activeAudio.duration) && activeAudio.duration > 0) {
            setAudioDuration(activeAudio.duration);
          }
          if (!animationFrameRef.current) {
            animationFrameRef.current = requestRaf(legacyLoop);
          }
        } else if (animationFrameRef.current) {
          cancelRaf(animationFrameRef.current);
          animationFrameRef.current = null;
        }
      };

      document.addEventListener("visibilitychange", legacyVisibilityHandler);
      animationFrameRef.current = requestRaf(legacyLoop);
    }

    return () => {
      window.removeEventListener("resize", handleWindowResize);
      unsubscribeQuality?.();
      resizeObserver?.disconnect();
      if (legacyVisibilityHandler) {
        document.removeEventListener("visibilitychange", legacyVisibilityHandler);
      }
      subscription?.stop();
      if (animationFrameRef.current) {
        cancelRaf(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      renderedQualityRef.current = null;

      // S5-4：卸载时 dispose 活动插件；registry 缓存中的实例下次 init 时会重新初始化
      activePluginRef.current?.dispose();
      activePluginRef.current = null;

      // 原地清空活跃数组（保留 ref 外壳与对象池，回到可视化时 resize 可零分配复用）
      particlesRef.current = idleParticles;
      idleParticles.length = 0;
      nebulaStars.length = 0;
      spectrumStars.length = 0;
      matrixDrops.length = 0;
      bokeh.length = 0;
      shockwaves.length = 0;

      // Clear canvas context if possible (though usually GC'd)
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [currentView, audioRef, setAudioCurrentTime, setAudioDuration]);

  // 常驻挂载，靠透明度 / 可见性切换。
  // 原来这里是 `if (currentView !== "visualization") return null`，于是每次切进可视化界面
  // 都要整块重建（画布、1000 个粒子、14 个特效初始化），同时还叠着一个作用在全屏画布上的
  // 缩放动画——两者并发就是"切一下卡一下"的来源。改成与 HomeView / PlayerView 一致的常驻
  // 交叉淡入后，三个主视图的切换手感才统一。
  const isVisible = shownView === "visualization";

  const canvasStyle = useVisualizationCanvasStyle(currentEffect, effectSettings);

  const hasCover = COVER_EFFECTS.includes(currentEffect);

  return (
    <motion.div
      ref={containerRef}
      data-stage-on={isVisible ? "" : undefined}
      className="stage-dark absolute inset-0 bg-black overflow-hidden font-sans"
      initial={false}
      animate={{ opacity: isVisible ? 1 : 0 }}
      // 进出都由收圆的动画过渡，自己不再慢慢变淡
      transition={{ duration: 0 }}
      style={{
        pointerEvents: isVisible ? "auto" : "none",
        // 隐藏时不参与绘制：常驻画布不应有任何渲染开销
        visibility: isVisible ? "visible" : "hidden",
        willChange: "opacity",
      }}
    >
      <canvas
        ref={canvasRef}
        onDoubleClick={() => void toggleFullscreen()}
        className="absolute inset-0 w-full h-full transition-[filter,transform,opacity] duration-1000 ease-out"
        style={isArriving ? { ...canvasStyle, opacity: 0, transition: "none" } : canvasStyle}
      />

      {/* Album Art floating in center */}
      <AnimatePresence>
        {hasCover && currentSong?.cover && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: -20 }}
            transition={{ type: "spring", stiffness: 150, damping: 25 }}
            className="absolute inset-0 flex items-center justify-center pointer-events-none"
          >
            <div
              ref={albumArtRef}
              className={`relative overflow-hidden ${
                currentEffect === "vinylGroove"
                  ? "w-48 h-48 md:w-72 md:h-72 rounded-full"
                  : "w-[240px] h-[240px] md:w-[360px] md:h-[360px] shadow-stage"
              }`}
              style={{
                willChange: "transform",
                transition: "transform 0.15s cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              <CoverImage
                src={currentSong.cover}
                alt="cover"
                fill
                size="hero"
                priority
                className="w-full h-full object-cover"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {!isArriving && (
        <StageControls
          isShown={isVisible}
          current={currentEffect}
          onPick={pickEffect}
          isFullscreen={isFullscreen}
          onFullscreen={() => void toggleFullscreen()}
          onSettings={() => setShowSettings(true)}
          onRecord={openRecording}
          onClose={closeStage}
        />
      )}

      {isTransitioning && (
        <div className="absolute inset-0 bg-black/50 z-50 pointer-events-none transition-opacity duration-500" />
      )}

      <VisualizationSettingsPanel
        isOpen={showSettings && isVisible}
        onClose={() => setShowSettings(false)}
      />

      <RecordingPanel
        isOpen={showRecording}
        isShown={isVisible}
        hasExtras={hasCover}
        frameSize={frameSize}
        onOpen={openRecording}
        onClose={() => setShowRecording(false)}
        canvasRef={canvasRef}
      />
    </motion.div>
  );
}
