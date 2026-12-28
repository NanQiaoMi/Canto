"use client";

import React, { useState, useCallback, useMemo } from "react";
import { TextTabs } from "@/components/library/hub/TextTabs";
import { SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import {
  HALO_SKINS,
  getHaloRenderMode,
  getHaloSkin,
  paintHaloPreview,
  type HaloPaintContext,
} from "@/lib/skins/halo/haloSkins";
import { usePerformanceV8Store } from "@/store/performanceV8Store";
import { usePlayerSkinStore } from "@/store/playerSkinStore";
import { useVisualSettingsStore, type ThemeConfig } from "@/store/visualSettingsStore";
import { useThemeStore } from "@/store/themeStore";

export interface PlayerSkin {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  gradientType: "linear" | "radial" | "conic";
  isBuiltIn?: boolean;
}

const BUILT_IN_SKINS: PlayerSkin[] = [
  {
    id: "default",
    name: "默认紫罗兰",
    primary: "rgb(147, 51, 234)",
    secondary: "rgb(59, 130, 246)",
    accent: "rgb(236, 72, 153)",
    background: "rgb(15, 15, 35)",
    gradientType: "linear",
    isBuiltIn: true,
  },
  {
    id: "sunset",
    name: "落日余晖",
    primary: "rgb(251, 146, 60)",
    secondary: "rgb(251, 113, 133)",
    accent: "rgb(234, 179, 8)",
    background: "rgb(30, 20, 15)",
    gradientType: "linear",
    isBuiltIn: true,
  },
  {
    id: "ocean",
    name: "深海蓝调",
    primary: "rgb(14, 165, 233)",
    secondary: "rgb(6, 182, 212)",
    accent: "rgb(34, 211, 238)",
    background: "rgb(10, 25, 47)",
    gradientType: "linear",
    isBuiltIn: true,
  },
  {
    id: "forest",
    name: "森林秘境",
    primary: "rgb(34, 197, 94)",
    secondary: "rgb(16, 185, 129)",
    accent: "rgb(132, 204, 22)",
    background: "rgb(10, 30, 20)",
    gradientType: "linear",
    isBuiltIn: true,
  },
  {
    id: "fire",
    name: "烈焰红",
    primary: "rgb(239, 68, 68)",
    secondary: "rgb(220, 38, 38)",
    accent: "rgb(249, 115, 22)",
    background: "rgb(40, 10, 10)",
    gradientType: "linear",
    isBuiltIn: true,
  },
  {
    id: "mint",
    name: "薄荷清凉",
    primary: "rgb(20, 184, 166)",
    secondary: "rgb(6, 182, 212)",
    accent: "rgb(45, 212, 191)",
    background: "rgb(10, 30, 30)",
    gradientType: "radial",
    isBuiltIn: true,
  },
  {
    id: "aurora",
    name: "极光幻彩",
    primary: "rgb(139, 92, 246)",
    secondary: "rgb(236, 72, 153)",
    accent: "rgb(34, 211, 238)",
    background: "rgb(15, 10, 30)",
    gradientType: "conic",
    isBuiltIn: true,
  },
  {
    id: "neon",
    name: "霓虹夜城",
    primary: "rgb(236, 72, 153)",
    secondary: "rgb(139, 92, 246)",
    accent: "rgb(6, 182, 212)",
    background: "rgb(10, 10, 20)",
    gradientType: "linear",
    isBuiltIn: true,
  },
];

const SKINS_STORAGE_KEY = "player_custom_skins";

export const usePlayerSkins = () => {
  const activeBaseSkinId = usePlayerSkinStore((state) => state.activeBaseSkinId);
  const setActiveBaseSkinId = usePlayerSkinStore((state) => state.setActiveBaseSkinId);
  const setThemeColors = useThemeStore((state) => state.setThemeColors);
  const setIsDynamicTheme = useThemeStore((state) => state.setIsDynamicTheme);
  const [customSkins, setCustomSkins] = useState<PlayerSkin[]>([]);

  const currentSkin = useMemo(
    () =>
      [...BUILT_IN_SKINS, ...customSkins].find((skin) => skin.id === activeBaseSkinId) ??
      BUILT_IN_SKINS[0],
    [activeBaseSkinId, customSkins]
  );

  // S6-7：只写 themeStore，不直接写 DOM 变量 —— CSS 变量由 useThemeVars 单点派生。
  const applySkinVariables = useCallback(
    (skin: PlayerSkin) => {
      setThemeColors({
        primary: skin.primary,
        secondary: skin.secondary,
        accent: skin.accent,
        background: skin.background,
        surface: skin.background,
        complementary: skin.secondary,
        gradient: [skin.primary, skin.secondary, skin.accent],
        text: "rgb(255, 255, 255)",
        textMuted: "rgba(255, 255, 255, 0.6)",
      });
    },
    [setThemeColors]
  );

  const loadCustomSkins = useCallback(() => {
    try {
      const stored = localStorage.getItem(SKINS_STORAGE_KEY);
      if (stored) {
        setCustomSkins(JSON.parse(stored));
      }
    } catch (error) {
      console.error("Error loading custom skins:", error);
    }
  }, []);

  const saveCustomSkin = useCallback(
    (skin: PlayerSkin) => {
      try {
        const newCustomSkins = [...customSkins, { ...skin, id: `custom_${Date.now()}` }];
        setCustomSkins(newCustomSkins);
        localStorage.setItem(SKINS_STORAGE_KEY, JSON.stringify(newCustomSkins));
      } catch (error) {
        console.error("Error saving custom skin:", error);
      }
    },
    [customSkins]
  );

  const deleteCustomSkin = useCallback(
    (skinId: string) => {
      try {
        const newCustomSkins = customSkins.filter((s) => s.id !== skinId);
        setCustomSkins(newCustomSkins);
        localStorage.setItem(SKINS_STORAGE_KEY, JSON.stringify(newCustomSkins));
        // Reset if active skin is deleted
        if (activeBaseSkinId === skinId) {
          setActiveBaseSkinId(BUILT_IN_SKINS[0].id);
        }
      } catch (error) {
        console.error("Error deleting custom skin:", error);
      }
    },
    [customSkins, activeBaseSkinId, setActiveBaseSkinId]
  );

  const applySkin = useCallback(
    (skin: PlayerSkin) => {
      setActiveBaseSkinId(skin.id);
      setIsDynamicTheme(false);
      applySkinVariables(skin);
    },
    [setActiveBaseSkinId, setIsDynamicTheme, applySkinVariables]
  );

  React.useEffect(() => {
    applySkinVariables(currentSkin);
  }, [currentSkin, applySkinVariables]);

  return {
    currentSkin,
    customSkins,
    builtInSkins: BUILT_IN_SKINS,
    loadCustomSkins,
    saveCustomSkin,
    deleteCustomSkin,
    applySkin,
  };
};

interface PlayerSkinsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PlayerSkinsPanel: React.FC<PlayerSkinsPanelProps> = ({ isOpen, onClose }) => {
  const {
    currentSkin,
    customSkins,
    builtInSkins,
    loadCustomSkins,
    saveCustomSkin,
    deleteCustomSkin,
    applySkin,
  } = usePlayerSkins();

  const [activeTab, setActiveTab] = useState<"skins" | "halo" | "themes">("skins");
  const [importError, setImportError] = useState(false);
  const [showCustomEditor, setShowCustomEditor] = useState(false);
  const [customSkinDraft, setCustomSkinDraft] = useState<Partial<PlayerSkin>>({});

  const activeHaloId = usePlayerSkinStore((state) => state.activeHaloId);
  const setActiveHaloId = usePlayerSkinStore((state) => state.setActiveHaloId);

  const customThemes = useVisualSettingsStore((state) => state.customThemes);
  const exportCurrentTheme = useVisualSettingsStore((state) => state.exportCurrentTheme);
  const importTheme = useVisualSettingsStore((state) => state.importTheme);
  const applyTheme = useVisualSettingsStore((state) => state.applyTheme);
  const deleteCustomTheme = useVisualSettingsStore((state) => state.deleteCustomTheme);
  const getBuiltInThemes = useVisualSettingsStore((state) => state.getBuiltInThemes);
  const performanceConfig = usePerformanceV8Store((state) => state.config);

  const [builtInThemes] = useState<ThemeConfig[]>(() => getBuiltInThemes());

  React.useEffect(() => {
    loadCustomSkins();
  }, [loadCustomSkins]);

  const handleExportTheme = () => {
    const json = exportCurrentTheme("自定义主题");
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "theme.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportTheme = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const text = ev.target?.result as string;
        setImportError(!importTheme(text));
      };
      reader.readAsText(file);
    };
    input.click();
  };

  const handleSaveCustomSkin = () => {
    if (customSkinDraft.name && customSkinDraft.primary && customSkinDraft.background) {
      const newSkin: PlayerSkin = {
        id: `custom_${Date.now()}`,
        name: customSkinDraft.name,
        primary: customSkinDraft.primary,
        secondary: customSkinDraft.secondary || customSkinDraft.primary,
        accent: customSkinDraft.accent || customSkinDraft.primary,
        background: customSkinDraft.background,
        gradientType: customSkinDraft.gradientType || "linear",
        isBuiltIn: false,
      };
      saveCustomSkin(newSkin);
      setShowCustomEditor(false);
      setCustomSkinDraft({});
    }
  };

  const activeHalo = getHaloSkin(activeHaloId);
  const haloRenderMode = getHaloRenderMode({
    targetFps: performanceConfig.targetFPS,
    reducedMotion:
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true,
  });

  const colorPresets = [
    ["rgb(147, 51, 234)", "紫色"],
    ["rgb(251, 146, 60)", "橙色"],
    ["rgb(239, 68, 68)", "红色"],
    ["rgb(34, 197, 94)", "绿色"],
    ["rgb(14, 165, 233)", "蓝色"],
    ["rgb(139, 92, 246)", "靛蓝"],
    ["rgb(236, 72, 153)", "粉色"],
    ["rgb(234, 179, 8)", "黄色"],
  ] as const;

  const closeEditor = () => {
    setShowCustomEditor(false);
    setCustomSkinDraft({});
  };

  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="播放器配色" width={640}>
      <div className="mb-3 mt-4 shrink-0">
        <TextTabs label="播放器配色" value={activeTab} options={TABS} onChange={setActiveTab} />
      </div>
      <div className={`${sheetStyles.body} custom-scrollbar pb-6`}>
        {activeTab === "skins" && (
          <>
            {builtInSkins.map((skin) => (
              <ColorRow
                key={skin.id}
                data-player-skin-id={skin.id}
                name={skin.name}
                colors={[skin.primary, skin.secondary, skin.accent]}
                isPicked={currentSkin.id === skin.id}
                onPick={() => applySkin(skin)}
              />
            ))}
            {customSkins.length > 0 && <h3 className={sheetStyles.group}>自己配的</h3>}
            {customSkins.map((skin) => (
              <ColorRow
                key={skin.id}
                data-player-skin-id={skin.id}
                name={skin.name}
                colors={[skin.primary, skin.secondary, skin.accent]}
                isPicked={currentSkin.id === skin.id}
                onPick={() => applySkin(skin)}
                onDelete={() => deleteCustomSkin(skin.id)}
              />
            ))}
            {!showCustomEditor && (
              <button
                type="button"
                className={`${sheetStyles.solid} mt-5 self-start`}
                onClick={() => setShowCustomEditor(true)}
              >
                自己配一套
              </button>
            )}
            {showCustomEditor && (
              <>
                <h3 className={sheetStyles.group}>自己配一套</h3>
                <input
                  type="text"
                  aria-label="名字"
                  placeholder="起个名字"
                  value={customSkinDraft.name || ""}
                  onChange={(e) => setCustomSkinDraft({ ...customSkinDraft, name: e.target.value })}
                  className={sheetStyles.field}
                />
                <p className="mt-5 text-soft">主色</p>
                <div role="group" aria-label="主色" className="mt-2 flex flex-wrap gap-3">
                  {colorPresets.map(([color, label]) => (
                    <button
                      key={label}
                      type="button"
                      title={label}
                      aria-label={label}
                      aria-pressed={customSkinDraft.primary === color}
                      onClick={() =>
                        setCustomSkinDraft({
                          ...customSkinDraft,
                          primary: color,
                          secondary: color,
                          accent: color,
                        })
                      }
                      className={`h-11 w-11 ${
                        customSkinDraft.primary === color
                          ? "outline outline-[3px] outline-offset-2 outline-ink"
                          : ""
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
                <p className="mt-5 text-soft">背景色</p>
                <div className="mt-2 flex items-center gap-4">
                  <input
                    type="color"
                    aria-label="挑背景色"
                    value={
                      /^#[0-9a-f]{6}$/i.test(customSkinDraft.background ?? "")
                        ? customSkinDraft.background
                        : "#0f0f23"
                    }
                    onChange={(e) =>
                      setCustomSkinDraft({ ...customSkinDraft, background: e.target.value })
                    }
                    className="h-11 w-11 shrink-0 cursor-pointer bg-transparent"
                  />
                  <input
                    type="text"
                    aria-label="背景色的写法"
                    placeholder="#0f0f23 或 rgb(15, 15, 35)"
                    value={customSkinDraft.background || ""}
                    onChange={(e) =>
                      setCustomSkinDraft({ ...customSkinDraft, background: e.target.value })
                    }
                    className={sheetStyles.field}
                  />
                </div>
                <div className="mt-6 flex items-center gap-5">
                  <button
                    type="button"
                    className={sheetStyles.solid}
                    onClick={handleSaveCustomSkin}
                    disabled={
                      !customSkinDraft.name ||
                      !customSkinDraft.primary ||
                      !customSkinDraft.background
                    }
                  >
                    保存
                  </button>
                  <Word onClick={closeEditor}>取消</Word>
                </div>
              </>
            )}
          </>
        )}

        {activeTab === "halo" && (
          <>
            <div className={`${sheetStyles.now} mb-2`}>
              <HaloPreviewCanvas skin={activeHalo} renderMode={haloRenderMode} />
              <b className={sheetStyles.big}>{activeHalo.name}</b>
            </div>
            {HALO_SKINS.map((halo) => (
              <ColorRow
                key={halo.id}
                name={halo.name}
                note={halo.description}
                colors={[halo.accent]}
                isPicked={activeHalo.id === halo.id}
                onPick={() => setActiveHaloId(halo.id)}
              />
            ))}
          </>
        )}

        {activeTab === "themes" && (
          <>
            {importError && (
              <p role="alert" className={`${sheetStyles.notice} mb-3 text-danger`}>
                这个文件不是主题文件，没有导入。
              </p>
            )}
            {builtInThemes.map((theme) => (
              <ColorRow
                key={theme.name}
                name={theme.name}
                colors={themeColors(theme)}
                onPick={() => applyTheme(theme)}
              />
            ))}
            {customThemes.length > 0 && <h3 className={sheetStyles.group}>自己存的</h3>}
            {customThemes.map((theme) => (
              <ColorRow
                key={theme.name}
                name={theme.name}
                colors={themeColors(theme)}
                onPick={() => applyTheme(theme)}
                onDelete={() => deleteCustomTheme(theme.name)}
              />
            ))}
            <div className="mt-6 flex gap-5">
              <Word onClick={handleExportTheme}>导出现在的主题</Word>
              <Word onClick={handleImportTheme}>导入主题文件</Word>
            </div>
          </>
        )}
      </div>
    </SideSheet>
  );
};

const TABS = [
  ["skins", "配色"],
  ["halo", "光圈"],
  ["themes", "主题"],
] as const;

const themeColors = ({ colors }: ThemeConfig) => [
  colors.primary,
  colors.secondary,
  colors.accent,
  colors.surface,
  colors.background,
];

interface ColorRowProps extends React.HTMLAttributes<HTMLDivElement> {
  name: string;
  note?: string;
  colors: string[];
  isPicked?: boolean;
  onPick: () => void;
  onDelete?: () => void;
}

/** 一套颜色一行，整行可点 */
function ColorRow({ name, note, colors, isPicked, onPick, onDelete, ...rest }: ColorRowProps) {
  return (
    <div
      {...rest}
      aria-current={isPicked || undefined}
      className={`${sheetStyles.row} ${sheetStyles.song}`}
      onClick={onPick}
    >
      <span aria-hidden="true" className="flex shrink-0">
        {colors.map((color, index) => (
          <span key={index} className="h-9 w-5" style={{ backgroundColor: color }} />
        ))}
      </span>
      <div className={sheetStyles.text}>
        <button type="button" className={sheetStyles.name}>
          {name}
        </button>
        {note && <span className={sheetStyles.note}>{note}</span>}
      </div>
      {isPicked && <span className="text-spot">正在用</span>}
      {onDelete && (
        <Word
          aria-label={`删掉 ${name}`}
          onClick={(event) => {
            event.stopPropagation();
            onDelete();
          }}
        >
          删掉
        </Word>
      )}
    </div>
  );
}

function HaloPreviewCanvas({
  skin,
  renderMode,
}: {
  skin: (typeof HALO_SKINS)[number];
  renderMode: ReturnType<typeof getHaloRenderMode>;
}) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);

  React.useEffect(() => {
    const context = canvasRef.current?.getContext("2d");
    if (!context) return;

    paintHaloPreview(context as unknown as HaloPaintContext, skin, {
      currentTime: 0,
      level: 0.72,
      renderMode,
    });
  }, [renderMode, skin]);

  return (
    <canvas
      ref={canvasRef}
      width={120}
      height={120}
      className="h-[120px] w-[120px] shrink-0 rounded-full bg-ink"
      aria-label={`${skin.name}的样子`}
    />
  );
}
