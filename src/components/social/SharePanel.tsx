"use client";

import React, { useState, useRef, useMemo, useCallback, useEffect } from "react";
import { PickRow, SelectRow } from "@/components/audio/AudioTool";
import { TextTabs } from "@/components/library/hub/TextTabs";
import {
  BarSlider,
  SideSheet,
  SwitchRow,
  Word,
  formatArtist,
  sheetStyles,
} from "@/components/paper/SideSheet";
import { toPng } from "html-to-image";
import { toast } from "@/components/shared/GlassToast";
import { posterLines } from "@/lib/lyrics/pickedLines";
import { usePlayerStore } from "@/store/playerStore";
import {
  DEFAULT_POSTER_CONFIG,
  POSTER_ASPECT_RATIO_PRESETS,
  POSTER_QUICK_PRESETS,
  POSTER_RESOLUTION_PRESETS,
  POSTER_TEMPLATE_META,
  POSTER_THEME_COLORS,
  applyPosterPreset,
  createPosterFileName,
  getPosterExportMeta,
  getPosterQualityChecks,
  getTemplateMeta,
  isPaperTemplate,
  withTemplate,
} from "@/utils/posterWorkshop";
import type { PosterConfig } from "@/utils/posterWorkshop";
import { PosterPreview, parseLyrics } from "./PosterTemplates";
import { engravePosterDisc } from "./PaperPosters";
import { ColorInput, ControlGroup, Swatches } from "./PosterControls";
import { PosterSheet } from "./PosterSheet";
import dynamic from "next/dynamic";
const FabricSharePanel = dynamic(
  () => import("./v2/FabricSharePanel").then((m) => m.FabricSharePanel),
  { ssr: false }
);

interface SharePanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const RENDER_WIDTH = 800;

const FONTS = [
  ["sans", "现代"],
  ["serif", "宋体"],
  ["mono", "等宽"],
  ["cursive", "手写"],
] as const;
const ALIGNMENTS = [
  ["left", "靠左"],
  ["center", "居中"],
  ["right", "靠右"],
] as const;
const EFFECTS = [
  ["none", "没有"],
  ["shadow", "阴影"],
  ["glow", "发光"],
  ["neon", "霓虹"],
  ["stroke", "描边"],
] as const;

export const SharePanel: React.FC<SharePanelProps> = ({ isOpen, onClose }) => {
  const [isV2, setIsV2] = useState(false);
  const currentSong = usePlayerStore((state) => state.currentSong);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [customLyric, setCustomLyric] = useState<string>("");
  const [isEditingLyric, setIsEditingLyric] = useState(false);
  const [selectedLyricLines, setSelectedLyricLines] = useState<string[]>([]);
  const [config, setConfig] = useState<PosterConfig>(DEFAULT_POSTER_CONFIG);
  const [resolution, setResolution] = useState<number>(2);

  const previewContainerRef = useRef<HTMLDivElement>(null);
  const posterRef = useRef<HTMLDivElement>(null);
  const [previewScale, setPreviewScale] = useState(1);

  const renderHeight = RENDER_WIDTH / config.aspectRatio;

  useEffect(() => {
    if (!isOpen) return;
    const container = previewContainerRef.current;
    if (!container) return;

    const updateScale = () => {
      const { width, height } = container.getBoundingClientRect();
      const padding = 8;
      const availableWidth = width - padding;
      const availableHeight = height - padding;

      const scaleX = availableWidth / RENDER_WIDTH;
      const scaleY = availableHeight / renderHeight;
      setPreviewScale(Math.max(0.05, Math.min(scaleX, scaleY)));
    };

    updateScale();
    window.addEventListener("resize", updateScale);
    return () => window.removeEventListener("resize", updateScale);
  }, [renderHeight, isOpen]);

  const posterSong = useMemo(
    () => currentSong && { ...currentSong, artist: formatArtist(currentSong.artist) },
    [currentSong]
  );

  const parsedLyrics = useMemo(() => {
    return currentSong?.lyrics ? parseLyrics(currentSong.lyrics) : [];
  }, [currentSong]);

  // 从全屏歌词带过来的几句：打开就摆在海报上
  const brought = posterLines.use();
  const [taken, setTaken] = useState<typeof brought>(null);
  if (brought && brought !== taken) {
    setTaken(brought);
    if (brought.songId === currentSong?.id) {
      const { lines } = brought;
      // 同一时刻的两行并成过一句，在这里的列表里找不到，就当自己写的
      const isListed = lines.every((line) => parsedLyrics.includes(line));
      setIsV2(false);
      setIsEditingLyric(!isListed);
      if (isListed) setSelectedLyricLines(lines);
      else setCustomLyric(lines.join("\n"));
      setConfig((prev) => ({ ...prev, maxLyricLines: Math.max(prev.maxLyricLines, lines.length) }));
    }
  }

  const effectiveSelectedLyricLines = useMemo(
    // 换歌之后，上一首选过的句子不能留在海报上
    () =>
      selectedLyricLines
        .filter((line) => parsedLyrics.includes(line))
        .slice(0, config.maxLyricLines),
    [config.maxLyricLines, parsedLyrics, selectedLyricLines]
  );

  const lyricLineCount = useMemo(() => {
    if (isEditingLyric) {
      return customLyric
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean).length;
    }

    if (effectiveSelectedLyricLines.length > 0) return effectiveSelectedLyricLines.length;
    return 0;
  }, [customLyric, effectiveSelectedLyricLines.length, isEditingLyric]);

  const exportMeta = useMemo(
    () => getPosterExportMeta(config, resolution, RENDER_WIDTH),
    [config, resolution]
  );

  const qualityChecks = useMemo(
    () =>
      getPosterQualityChecks({
        config,
        resolution,
        lyricLineCount,
        hasCover: Boolean(currentSong?.cover),
      }),
    [config, currentSong?.cover, lyricLineCount, resolution]
  );

  const updateConfig = useCallback(
    <K extends keyof PosterConfig>(key: K, value: PosterConfig[K]) => {
      setConfig((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const applyQuickPreset = useCallback((presetId: (typeof POSTER_QUICK_PRESETS)[number]["id"]) => {
    setConfig((prev) => applyPosterPreset(prev, presetId));
  }, []);

  const drawPoster = async (poster: HTMLElement) => {
    // 唱片在后台刻，没刻好就存会是空的
    if (posterSong && isPaperTemplate(config.template)) await engravePosterDisc(posterSong);
    return toPng(poster, {
      cacheBust: true,
      quality: 1.0,
      // 预览是用 CSS 缩小的，节点本身是 800 宽，按倍数导出就是清楚的
      pixelRatio: resolution,
    });
  };

  const handleSaveImage = async () => {
    if (!posterRef.current || !currentSong) return;
    setIsGenerating(true);
    try {
      const dataUrl = await drawPoster(posterRef.current);
      const link = document.createElement("a");
      link.download = createPosterFileName(currentSong.title, config.template);
      link.href = dataUrl;
      link.click();
      toast.success("海报存好了");
    } catch (error) {
      console.error("Failed to generate poster:", error);
      toast.error("没存成，再试一次");
    } finally {
      setIsGenerating(false);
    }
  };

  const toggleLyricLine = useCallback(
    (line: string) => {
      setSelectedLyricLines((all) => {
        const prev = all.filter((l) => parsedLyrics.includes(l));
        if (prev.includes(line)) return prev.filter((l) => l !== line);
        if (prev.length >= config.maxLyricLines) return prev;
        return [...prev, line];
      });
    },
    [config.maxLyricLines, parsedLyrics]
  );

  const displayLyric = isEditingLyric ? customLyric : effectiveSelectedLyricLines.join("\n");

  const handleCopyImage = async () => {
    if (!posterRef.current || !currentSong) return;
    try {
      const dataUrl = await drawPoster(posterRef.current);
      const blob = await (await fetch(dataUrl)).blob();
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("没复制成，用「存成图片」吧");
    }
  };

  const slider = (
    key: {
      [K in keyof PosterConfig]: PosterConfig[K] extends number ? K : never;
    }[keyof PosterConfig],
    label: string,
    min: number,
    max: number,
    step = 0.01
  ) => (
    <BarSlider
      label={label}
      value={config[key]}
      min={min}
      max={max}
      step={step}
      display={step === 1 ? config[key] : config[key].toFixed(2)}
      onChange={(value) => updateConfig(key, value)}
    />
  );

  const template = getTemplateMeta(config.template);
  const activePreset = POSTER_QUICK_PRESETS.find((preset) =>
    Object.entries(preset.config).every(
      ([key, value]) => config[key as keyof PosterConfig] === value
    )
  );
  const aspect = POSTER_ASPECT_RATIO_PRESETS.find(
    (preset) => Math.abs(config.aspectRatio - preset.value) < 0.01
  );

  if (isOpen && isV2) {
    return (
      <FabricSharePanel isOpen={isOpen} onClose={onClose} onSwitchBack={() => setIsV2(false)} />
    );
  }

  if (!currentSong) {
    return (
      <SideSheet isOpen={isOpen} onClose={onClose} title="歌词海报">
        <p className="mt-6 text-soft">先放一首歌，再给它做海报。</p>
      </SideSheet>
    );
  }

  return (
    <PosterSheet
      isOpen={isOpen}
      onClose={onClose}
      title="歌词海报"
      actions={
        <>
          <Word onClick={() => setIsV2(true)}>自由摆放</Word>
          <Word onClick={() => setConfig(DEFAULT_POSTER_CONFIG)}>恢复默认</Word>
        </>
      }
      preview={
        <div
          ref={previewContainerRef}
          className="flex h-full w-full items-center justify-center overflow-hidden"
        >
          <div
            className="shrink-0"
            style={{
              width: RENDER_WIDTH,
              height: renderHeight,
              transform: `scale(${previewScale})`,
            }}
          >
            <PosterPreview
              song={posterSong ?? currentSong}
              lyric={displayLyric}
              config={config}
              posterRef={posterRef}
              renderHeight={renderHeight}
            />
          </div>
        </div>
      }
      footer={
        <>
          <span className="tabular-nums text-soft">
            {exportMeta.width} × {exportMeta.height}
          </span>
          <div className="flex items-center gap-5">
            <Word onClick={() => void handleCopyImage()}>{copied ? "已复制" : "复制"}</Word>
            <button
              type="button"
              className={sheetStyles.solid}
              disabled={isGenerating}
              onClick={() => void handleSaveImage()}
            >
              {isGenerating ? "正在存" : "存成图片"}
            </button>
          </div>
        </>
      }
    >
      <ControlGroup title="现成的">
        <TextTabs
          label="现成的"
          value={activePreset?.id ?? ""}
          options={POSTER_QUICK_PRESETS.map((preset) => [preset.id, preset.nameZh] as const)}
          onChange={(id) => {
            const preset = POSTER_QUICK_PRESETS.find((item) => item.id === id);
            if (preset) applyQuickPreset(preset.id);
          }}
        />
        <p className="mt-2 text-body text-soft">
          {activePreset?.descriptionZh ?? "按下面的设置，自己配的"}
        </p>
      </ControlGroup>

      <ControlGroup title="样子">
        <TextTabs
          label="样子"
          value={config.template}
          options={POSTER_TEMPLATE_META.map((item) => [item.id, item.nameZh] as const)}
          onChange={(id) => setConfig((prev) => withTemplate(prev, id))}
        />
        <p className="mt-2 text-body text-soft">{template.descriptionZh}</p>
        {template.supportsThemeColor && (
          <Swatches
            colors={POSTER_THEME_COLORS}
            value={config.primaryColor}
            onChange={(color) => updateConfig("primaryColor", color)}
          />
        )}
      </ControlGroup>

      <ControlGroup title="歌词">
        <div className={sheetStyles.acts}>
          <Word onClick={() => setIsEditingLyric(!isEditingLyric)}>
            {isEditingLyric ? "从歌词里选" : "自己写"}
          </Word>
          {effectiveSelectedLyricLines.length > 0 && !isEditingLyric && (
            <Word onClick={() => setSelectedLyricLines([])}>
              清掉选的 {effectiveSelectedLyricLines.length} 行
            </Word>
          )}
        </div>
        {isEditingLyric ? (
          <textarea
            rows={4}
            aria-label="自己写的歌词"
            value={customLyric}
            onChange={(event) => setCustomLyric(event.target.value)}
            placeholder="一行一句"
            className={`${sheetStyles.box} mt-3 resize-none !bg-sheet`}
          />
        ) : parsedLyrics.length > 0 ? (
          <div className="custom-scrollbar mt-3 max-h-[300px] overflow-y-auto pr-1">
            {parsedLyrics.map((line, index) => {
              const isPicked = effectiveSelectedLyricLines.includes(line);
              return (
                <button
                  key={index}
                  type="button"
                  role="checkbox"
                  aria-checked={isPicked}
                  disabled={!isPicked && effectiveSelectedLyricLines.length >= config.maxLyricLines}
                  onClick={() => toggleLyricLine(line)}
                  className="flex w-full items-center gap-3 border-t border-line py-2 text-left disabled:opacity-45"
                >
                  <span aria-hidden="true" className={sheetStyles.tick}>
                    {isPicked ? "✓" : ""}
                  </span>
                  <span className="min-w-0 break-words">{line}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="mt-3 text-soft">这首歌没有歌词，可以自己写。</p>
        )}
        <div className="mt-3">
          {slider("maxLyricLines", "最多几行", 1, 10, 1)}
          {slider("lyricSize", "字号", 0.2, 3)}
          {slider("lineSpacing", "行距", 0.8, 2.5, 0.05)}
        </div>
        <SelectRow
          label="字体"
          value={config.lyricFont}
          options={FONTS}
          onChange={(value) => updateConfig("lyricFont", value)}
        />
        <SelectRow
          label="对齐"
          value={config.lyricAlignment}
          options={ALIGNMENTS}
          onChange={(value) => updateConfig("lyricAlignment", value)}
        />
        <SelectRow
          label="字的效果"
          value={config.textEffect}
          options={EFFECTS}
          onChange={(value) => updateConfig("textEffect", value)}
        />
        <div className={sheetStyles.row}>
          <b className={`${sheetStyles.name} flex-1`}>字的颜色</b>
          <ColorInput
            label="字的颜色"
            value={config.lyricColor}
            onChange={(color) => updateConfig("lyricColor", color)}
          />
        </div>
      </ControlGroup>

      <ControlGroup title="封面">
        {slider("coverScale", "大小", 0.3, 2.5)}
        {slider("coverYOffset", "上下", -4, 4)}
        {slider("coverRadius", "圆角", 0, 2)}
      </ControlGroup>

      <ControlGroup title="歌名和歌手">
        {slider("titleSize", "歌名大小", 0.1, 3)}
        {slider("titleYOffset", "歌名上下", -3, 3)}
        {slider("artistOpacity", "歌手深浅", 0, 1)}
      </ControlGroup>

      <ControlGroup title="背景和装饰">
        {config.template === "apple" && (
          <>
            {slider("blurIntensity", "背景虚化", 0, 3)}
            {slider("overlayDepth", "背景压暗", 0, 1)}
          </>
        )}
        {slider("noiseOpacity", "颗粒", 0, 1)}
        <SwitchRow
          label="波形"
          checked={config.showWaveform}
          onChange={(value) => updateConfig("showWaveform", value)}
        />
        <SwitchRow
          label="二维码图案"
          note="只是装饰，扫不出东西"
          checked={config.showQRCode}
          onChange={(value) => updateConfig("showQRCode", value)}
        />
      </ControlGroup>

      <ControlGroup title="图片">
        <TextTabs
          label="形状"
          value={aspect?.nameZh ?? ""}
          options={POSTER_ASPECT_RATIO_PRESETS.map(
            (preset) => [preset.nameZh, preset.nameZh] as const
          )}
          onChange={(name) => {
            const preset = POSTER_ASPECT_RATIO_PRESETS.find((item) => item.nameZh === name);
            if (preset) updateConfig("aspectRatio", preset.value);
          }}
        />
        {POSTER_RESOLUTION_PRESETS.map((preset) => (
          <PickRow
            key={preset.pixelRatio}
            title={preset.labelZh}
            note={getPosterExportMeta(config, preset.pixelRatio, RENDER_WIDTH).label}
            picked={resolution === preset.pixelRatio}
            onClick={() => setResolution(preset.pixelRatio)}
          />
        ))}
      </ControlGroup>

      <ControlGroup title="存之前看一眼">
        {qualityChecks.map((check) => (
          <div key={check.id} className="flex gap-4 border-t border-line py-2">
            <b className="w-20 shrink-0">{check.labelZh}</b>
            <span className={check.passed ? "text-soft" : "text-warning"}>{check.detailZh}</span>
          </div>
        ))}
      </ControlGroup>
    </PosterSheet>
  );
};
