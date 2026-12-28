"use client";

import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import {
  Radio,
  Type,
  Database,
  Wrench,
  Search,
  Maximize2,
  Minimize2,
  Hand,
  Keyboard,
  ChevronDown,
  Disc3,
  Sparkles,
  Waves,
  FileText,
  Heart,
  ListOrdered,
  Dna,
  TrendingUp,
  Activity,
  Scissors,
  HardDrive,
  Settings,
  MoreHorizontal,
  Shuffle,
  Moon,
  SlidersHorizontal,
  Archive,
  Compass,
  ArrowRightLeft,
  Plus,
  UserRound,
} from "lucide-react";
import { usePanelStore, type PanelName } from "@/store/panelStore";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { useToastStore } from "@/store/toastStore";
import { useGestureSettingsStore } from "@/store/gestureSettingsStore";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useModKeyLabel } from "@/hooks/useModKeyLabel";
import { useUserAccountStore } from "@/store/userAccountStore";
import {
  HEADER_COLLAPSE_QUERY,
  HEADER_COMPACT_QUERY,
  HEADER_PHONE_QUERY,
} from "@/components/layout/headerBreakpoints";

export interface NavHubSubItem {
  id: PanelName | string;
  label: string;
  icon: React.ReactNode;
  action: () => void;
  desc?: string;
  badge?: string;
}

export interface NavHubConfig {
  id: string;
  label: string;
  icon: React.ReactNode;
  items: NavHubSubItem[];
}

export interface AppleUnifiedNavIslandProps {
  isSearchOpen?: boolean;
  hasActiveToast?: boolean;
}

function QuickActionMenuItem({
  title,
  onClick,
  active,
  panelPrefetch,
  children,
}: {
  title: string;
  onClick: () => void;
  active?: boolean;
  panelPrefetch?: PanelName;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      data-panel-prefetch={panelPrefetch}
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-3 py-2.5 text-body transition-colors ${
        active
          ? "bg-white/[0.12] font-semibold text-fg"
          : "text-fg-secondary hover:bg-white/[0.08] hover:text-fg"
      }`}
      title={title}
    >
      <span className="shrink-0 opacity-80">{children}</span>
      <span className="truncate">{title}</span>
    </button>
  );
}

export function AppleUnifiedNavIsland({
  isSearchOpen: isSearchOpenProp,
  hasActiveToast: hasActiveToastProp,
}: AppleUnifiedNavIslandProps = {}) {
  const router = useRouter();
  const openPanel = usePanelStore((state) => state.openPanel);
  const openManagementModal = useSourceConfigStore((state) => state.openManagementModal);
  const isFullscreen = useUiShellStore((state) => state.fullscreenSurface === "panel");
  const toggleFullscreen = useUiShellStore((state) => state.toggleFullscreen);
  const setCurrentView = useUiShellStore((state) => state.setCurrentView);
  const setIsNavMenuOpen = useUiShellStore((state) => state.setIsNavMenuOpen);
  const storeSearchOpen = usePanelStore((state) => Boolean(state.panels?.search));
  // S6-6a：toast 事实在 toastStore，导航岛只订阅长度而不随 uiStore 整店变化重渲染。
  const storeHasToast = useToastStore((state) => state.toasts.length > 0);

  const isSearchOpen = isSearchOpenProp ?? storeSearchOpen;
  const hasActiveToast = hasActiveToastProp ?? storeHasToast;
  const isGestureEnabled = useGestureSettingsStore((state) => state.enabled);
  const toggleGestureEnabled = useGestureSettingsStore((state) => state.toggleEnabled);
  // 微按钮组收起（并让出左侧计数）的断点由 HeaderToolbar 共用，数字来历见 headerBreakpoints.ts：
  // 岛收起后宽 612，配上右集群全量标签 446，正好让「岛居中」在 1600 以上成立。
  const isCompactHeader = useMediaQuery(HEADER_COMPACT_QUERY);
  const isCollapsed = useMediaQuery(HEADER_COLLAPSE_QUERY);
  const isPhone = useMediaQuery(HEADER_PHONE_QUERY);
  const searchShortcut = useModKeyLabel("K");
  const accountName = useUserAccountStore((state) => state.neteaseUser?.nickname);
  const [moreOpen, setMoreOpen] = useState(false);

  const [activeHubId, setActiveHubId] = useState<string | null>(null);
  const [hoveredHubId, setHoveredHubId] = useState<string | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const islandRef = useRef<HTMLDivElement>(null);

  // 当全局搜索打开时，自动收起展开中的导航子菜单，保持界面整洁下移
  useEffect(() => {
    if (isSearchOpen && activeHubId !== null) {
      // 关闭全局搜索时收起导航子菜单，与外部 UI 状态同步
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setActiveHubId(null);
    }
  }, [isSearchOpen, activeHubId]);

  // 1. 四大核心 Hub 配置（短名词 ≤4 字、不重复、功能与目标一致）
  const hubs: NavHubConfig[] = [
    {
      id: "source-stage",
      label: "舞台",
      icon: <Radio className="w-4 h-4" />,
      items: [
        {
          id: "audioSourceManager",
          label: "音源",
          icon: <Radio className="w-4 h-4" />,
          action: () => openManagementModal("matrix"),
          desc: "解析通道与降级切换",
        },
        {
          id: "shelf3D",
          label: "唱片架",
          icon: <Disc3 className="w-4 h-4" />,
          action: () => openPanel("shelf3D"),
          desc: "3D 封面浏览",
        },
        {
          id: "v8Visualizer",
          label: "可视化",
          icon: <Waves className="w-4 h-4" />,
          action: () => setCurrentView("visualization"),
          desc: "全屏音频可视化",
        },
      ],
    },
    {
      id: "lyrics-typography",
      label: "歌词",
      icon: <Type className="w-4 h-4" />,
      items: [
        {
          id: "lyricSettings",
          label: "歌词设置",
          icon: <Type className="w-4 h-4" />,
          action: () => openPanel("lyricSettings"),
          desc: "排版、逐字与偏移",
        },
        {
          id: "lyricsCardExport",
          label: "歌词海报",
          icon: <FileText className="w-4 h-4" />,
          action: () => openPanel("share"),
          desc: "导出歌词图片",
        },
      ],
    },
    {
      id: "library-discovery",
      label: "发现",
      icon: <Database className="w-4 h-4" />,
      items: [
        {
          id: "libraryManager",
          label: "曲库",
          icon: <Database className="w-4 h-4" />,
          action: () => {
            router.push("/data-manager");
          },
          desc: "导入与管理歌曲",
        },
        {
          id: "accountCenter",
          label: "云账号",
          icon: <Heart className="w-4 h-4" />,
          action: () => openPanel("accountCenter"),
          desc: "多平台个人歌单",
        },
        {
          id: "dailyRecommend",
          label: "每日推荐",
          icon: <Sparkles className="w-4 h-4" />,
          action: () => openPanel("dailyRecommendation"),
          desc: "按听歌记录推荐",
        },
        {
          id: "smartPlaylists",
          label: "智能歌单",
          icon: <ListOrdered className="w-4 h-4" />,
          action: () => openPanel("smartPlaylist"),
          desc: "按规则自动分组",
        },
        {
          id: "smartMix",
          label: "智能混音",
          icon: <Shuffle className="w-4 h-4" />,
          action: () => openPanel("smartMixSession"),
          desc: "按种子或随机生成",
        },
        {
          id: "emotionMatrix",
          label: "情感矩阵",
          icon: <Compass className="w-4 h-4" />,
          action: () => openPanel("emotionMatrix"),
          desc: "二维情绪分布",
        },
        {
          id: "musicTasteRadar",
          label: "听歌报告",
          icon: <Dna className="w-4 h-4" />,
          action: () => openPanel("dnaJournal"),
          desc: "听歌统计与口味",
        },
        {
          id: "listeningHistory",
          label: "听歌记录",
          icon: <TrendingUp className="w-4 h-4" />,
          action: () => openPanel("listeningHistory"),
          desc: "最近播放与排行",
        },
      ],
    },
    {
      id: "pro-tools",
      label: "工具",
      icon: <Wrench className="w-4 h-4" />,
      items: [
        {
          id: "studioEQ",
          label: "均衡器",
          icon: <Activity className="w-4 h-4" />,
          action: () => openPanel("eq"),
          desc: "10 段频段调节",
        },
        {
          id: "crossfadeMixer",
          label: "交叉淡入",
          icon: <SlidersHorizontal className="w-4 h-4" />,
          action: () => openPanel("crossfadeMixer"),
          desc: "切歌过渡与节拍",
        },
        {
          id: "sleepTimer",
          label: "睡眠定时",
          icon: <Moon className="w-4 h-4" />,
          action: () => openPanel("sleepTimer"),
          desc: "定时停止播放",
        },
        {
          id: "formatConverter",
          label: "格式转换",
          icon: <ArrowRightLeft className="w-4 h-4" />,
          action: () => openPanel("formatConverter"),
          desc: "音频格式转码",
        },
        {
          id: "ringtoneCutter",
          label: "整轨切割",
          icon: <Scissors className="w-4 h-4" />,
          action: () => openPanel("trackCutter"),
          desc: "按 CUE 拆分并导出",
        },
        {
          id: "offlineStorage",
          label: "离线缓存",
          icon: <HardDrive className="w-4 h-4" />,
          action: () => openPanel("offlineCache"),
          desc: "本地缓存管理",
        },
        {
          id: "backupRestore",
          label: "备份恢复",
          icon: <Archive className="w-4 h-4" />,
          action: () => openPanel("backupRestore"),
          desc: "导出与恢复配置",
        },
        {
          id: "professionalTools",
          label: "专业工具",
          icon: <Wrench className="w-4 h-4" />,
          action: () => openPanel("professionalTools"),
          desc: "指纹、DSD 与曲库检查",
        },
      ],
    },
  ];

  // 2. 统一快捷动作清单（宽屏内联与窄屏溢出菜单共用同一份配置，消除重复入口）
  const quickActions: Array<{
    id: string;
    title: string;
    active?: boolean;
    panelPrefetch?: PanelName;
    onClick: () => void;
    menuIcon: React.ReactNode;
    inlineIcon: React.ReactNode;
  }> = [
    {
      id: "fullscreen",
      title: isFullscreen ? "退出全屏" : "全屏沉浸",
      onClick: toggleFullscreen,
      menuIcon: isFullscreen ? (
        <Minimize2 className="w-4 h-4" />
      ) : (
        <Maximize2 className="w-4 h-4" />
      ),
      inlineIcon: isFullscreen ? (
        <Minimize2 className="w-3.5 h-3.5" />
      ) : (
        <Maximize2 className="w-3.5 h-3.5" />
      ),
    },
    {
      id: "gesture",
      title: isGestureEnabled ? "关闭隔空手势" : "隔空手势控制",
      active: isGestureEnabled,
      onClick: toggleGestureEnabled,
      menuIcon: <Hand className="w-4 h-4" />,
      inlineIcon: <Hand className="w-3.5 h-3.5" />,
    },
    {
      id: "keyboardShortcuts",
      title: "键盘快捷键",
      onClick: () => openPanel("keyboardShortcuts"),
      menuIcon: <Keyboard className="w-4 h-4" />,
      inlineIcon: <Keyboard className="w-3.5 h-3.5" />,
    },
    {
      id: "settings",
      title: "偏好设置",
      panelPrefetch: "settings",
      onClick: () => openPanel("settings"),
      menuIcon: <Settings className="w-4 h-4" />,
      inlineIcon: <Settings className="w-3.5 h-3.5" />,
    },
  ];

  // 窄窗口下，顶栏右侧四个入口放不下，由「更多」菜单承接
  const headerActions = [
    {
      id: "aiAgent",
      title: "AI 找歌",
      onClick: () => openPanel("aiAgent"),
      icon: <Sparkles className="w-4 h-4" />,
    },
    {
      id: "sources",
      title: "音源管理",
      onClick: () => openManagementModal(),
      icon: <Radio className="w-4 h-4" />,
    },
    {
      id: "account",
      title: accountName || "登录云音乐",
      onClick: () => openPanel("accountCenter"),
      icon: <UserRound className="w-4 h-4" />,
    },
    {
      id: "library",
      title: "管理曲库",
      onClick: () => router.push("/data-manager"),
      icon: <Plus className="w-4 h-4" />,
    },
  ];

  // 全局 Click-Outside, Esc 与 Wheel 滚动自动收回监听
  useEffect(() => {
    setIsNavMenuOpen(activeHubId !== null);

    const handleClickOutside = (e: MouseEvent) => {
      if (islandRef.current && !islandRef.current.contains(e.target as Node)) {
        setActiveHubId(null);
        // 溢出菜单挂在导航岛内部，岛外点击也必须收起，
        // 否则窄屏打开「更多快捷操作」后只能靠再点一次按钮或选中菜单项才能关掉。
        setMoreOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveHubId(null);
        setMoreOpen(false);
      }
    };
    const handleWheel = () => {
      if (activeHubId !== null) {
        setActiveHubId(null);
      }
      setMoreOpen(false);
    };

    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("wheel", handleWheel, { passive: true });
    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("wheel", handleWheel);
    };
  }, [activeHubId, moreOpen, setIsNavMenuOpen]);

  const handleMouseEnterHub = (hubId: string) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setHoveredHubId(hubId);
  };

  const handleMouseLeaveIsland = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setHoveredHubId(null);
    }, 150);
  };

  return (
    <motion.div
      ref={islandRef}
      data-testid="apple-unified-nav-island"
      data-search-avoidance={isSearchOpen ? "shifted" : hasActiveToast ? "toast-avoidance" : "idle"}
      onMouseLeave={handleMouseLeaveIsland}
      animate={{
        y: isSearchOpen ? 56 : hasActiveToast ? 46 : 0,
        scale: isSearchOpen ? 0.99 : 1,
      }}
      transition={{
        type: "spring",
        stiffness: 380,
        damping: 32,
        mass: 0.8,
      }}
      style={{
        transform: "translate3d(0, 0, 0)",
        willChange: "transform",
      }}
      className="relative flex items-center select-none z-50 font-sans"
    >
      {/* 核心玻璃岛胶囊 (Mac Style Monolithic Capsule) */}
      <div
        className={`relative h-[42px] ${isPhone ? "px-1 gap-0" : "px-2.5 gap-1"} rounded-full border border-line-strong bg-surface-float shadow-float backdrop-blur-float backdrop-saturate-150 flex items-center`}
      >
        {/* 1. 四大核心 Hub 导航 */}
        {hubs.map((hub, index) => {
          const isActive = activeHubId === hub.id;
          const isHovered = hoveredHubId === hub.id;

          return (
            // 手机上下拉浮窗改为相对整个岛右对齐，否则中间两项会伸出屏幕
            <div key={hub.id} className={isPhone ? undefined : "relative"}>
              <button
                type="button"
                onMouseEnter={() => handleMouseEnterHub(hub.id)}
                onClick={() => setActiveHubId(isActive ? null : hub.id)}
                className={`relative h-[32px] ${isPhone ? "px-1.5" : "px-3"} rounded-full flex items-center gap-1.5 text-body font-medium tracking-tight whitespace-nowrap flex-shrink-0 transition-colors z-10 ${isActive || isHovered ? "text-fg" : "text-fg-secondary"}`}
              >
                {/* 流动高光滑块 */}
                {(isActive || isHovered) && (
                  <motion.div
                    layoutId="island-hover-pill"
                    transition={{
                      type: "spring",
                      stiffness: 400,
                      damping: 32,
                      mass: 0.8,
                    }}
                    className="absolute inset-0 rounded-full bg-white/[0.12] border border-line -z-10"
                  />
                )}

                {!isPhone && (
                  <span className="shrink-0 flex items-center justify-center">{hub.icon}</span>
                )}
                <span className="whitespace-nowrap">{hub.label}</span>

                {!isPhone && (
                  <motion.div
                    animate={{
                      opacity: isActive || isHovered ? 0.85 : 0,
                      rotate: isActive ? 180 : 0,
                      scale: isActive || isHovered ? 1 : 0.6,
                    }}
                    transition={{ duration: 0.2 }}
                    className="w-3 h-3 flex items-center justify-center shrink-0"
                  >
                    <ChevronDown className="w-3 h-3" />
                  </motion.div>
                )}
              </button>

              {/* 紧凑自适应下拉浮窗 (直接相对该按钮锚定，宽度 220px，绝不遮挡中央大时钟) */}
              <AnimatePresence>
                {isActive && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.95 }}
                    transition={{
                      type: "spring",
                      stiffness: 420,
                      damping: 28,
                      mass: 0.6,
                    }}
                    className={`absolute top-full mt-2.5 w-[220px] rounded-float border border-line-strong bg-surface-base/95 shadow-float overflow-hidden z-[9999] ${
                      isPhone || index > 1 ? "right-0" : "left-0"
                    }`}
                  >
                    <div className="p-1.5 space-y-0.5 max-h-[calc(100vh-80px)] overflow-y-auto">
                      {hub.items.map((item) => (
                        <motion.button
                          key={item.id}
                          type="button"
                          whileHover={{ x: 3, backgroundColor: "rgba(255, 255, 255, 0.08)" }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => {
                            item.action();
                            setActiveHubId(null);
                          }}
                          className="w-full group flex items-start gap-2.5 p-2 rounded-card transition-colors text-left"
                        >
                          <div className="mt-0.5 p-1 rounded-control bg-white/[0.06] text-fg-secondary group-hover:text-fg transition-colors shrink-0">
                            {item.icon}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-body font-medium text-fg tracking-tight truncate">
                                {item.label}
                              </span>
                              {item.badge && (
                                <span className="px-1.5 rounded-control text-caption bg-white/10 text-fg-secondary">
                                  {item.badge}
                                </span>
                              )}
                            </div>
                            {item.desc && (
                              <p className="text-caption text-fg-tertiary mt-0.5 truncate">
                                {item.desc}
                              </p>
                            )}
                          </div>
                        </motion.button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}

        {/* 2. 微细半透明分割线 */}
        <div className="w-[1px] h-3.5 bg-line-strong mx-1 shrink-0" />

        {/* 3. 快捷微按钮组 (搜索 / 全屏 / 手势 / 快捷键)
            宽屏内联；<1680 收进「更多」溢出菜单，只留搜索。
            这条断点最初的理由是「导航岛会压住右侧集群」——那个理由是错的：
            当时岛用 absolute left-1/2 居中、脱离了文档流，才会与右侧集群重叠；
            现在 HeaderToolbar 已把岛改回 flex 兄弟（见该文件注释），重叠在布局上不可能发生。
            现在它服务于另一条要求：岛要在窗口居中，就得让左右两栏等宽，
            而岛全量时宽 703，需要 1643px 才放得下（算法见 headerBreakpoints.ts）。 */}
        <div className="flex items-center gap-0.5 px-0.5">
          <button
            type="button"
            data-panel-prefetch="search"
            onClick={() => openPanel("search")}
            className="w-7 h-7 rounded-full flex items-center justify-center text-fg-secondary hover:text-fg hover:bg-white/[0.12] transition-all active:scale-95"
            title={`全局搜索 (${searchShortcut})`}
          >
            <Search className="w-3.5 h-3.5" />
          </button>

          {isCompactHeader ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMoreOpen((v) => !v)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-fg-secondary hover:text-fg hover:bg-white/[0.12] transition-all active:scale-95"
                title="更多快捷操作"
                aria-expanded={moreOpen}
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>
              {moreOpen && (
                <div className="absolute right-0 top-full mt-2 w-52 rounded-float border border-line-strong bg-surface-base/95 shadow-float overflow-hidden z-50 py-1">
                  {isCollapsed && (
                    <div className="pb-1 mb-1 border-b border-line">
                      {headerActions.map((action) => (
                        <QuickActionMenuItem
                          key={action.id}
                          title={action.title}
                          onClick={() => {
                            action.onClick();
                            setMoreOpen(false);
                          }}
                        >
                          {action.icon}
                        </QuickActionMenuItem>
                      ))}
                    </div>
                  )}
                  {quickActions.map((action) => (
                    <QuickActionMenuItem
                      key={action.id}
                      title={action.title}
                      active={action.active}
                      panelPrefetch={action.panelPrefetch}
                      onClick={() => {
                        action.onClick();
                        setMoreOpen(false);
                      }}
                    >
                      {action.menuIcon}
                    </QuickActionMenuItem>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              {quickActions.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  data-panel-prefetch={action.panelPrefetch}
                  onClick={action.onClick}
                  className={`w-7 h-7 rounded-full flex items-center justify-center transition-all active:scale-95 ${
                    action.active
                      ? "bg-white/[0.16] text-fg border border-line-strong"
                      : "text-fg-secondary hover:text-fg hover:bg-white/[0.12]"
                  }`}
                  title={action.title}
                >
                  {action.inlineIcon}
                </button>
              ))}
            </>
          )}
        </div>
      </div>
    </motion.div>
  );
}
