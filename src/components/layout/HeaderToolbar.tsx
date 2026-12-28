"use client";

import React from "react";
import { motion } from "framer-motion";
import { Plus, Radio, Sparkles, UserRound } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { usePanelStore } from "@/store/panelStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useUserAccountStore } from "@/store/userAccountStore";
import { useSourceConfigStore } from "@/store/sourceConfigStore";

import { Logo } from "@/components/layout/Logo";
import { AppleUnifiedNavIsland } from "@/components/layout/AppleUnifiedNavIsland";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import {
  HEADER_COLLAPSE_QUERY,
  HEADER_COMPACT_QUERY,
  HEADER_ICON_ONLY_QUERY,
  HEADER_PHONE_QUERY,
} from "@/components/layout/headerBreakpoints";

/** 顶栏胶囊统一样式：中性白图标与文字，不带装饰色 */
const PILL_CLASS =
  "h-[36px] rounded-full border border-line hover:border-line-strong bg-surface-content hover:bg-white/[0.12] shadow-raise flex items-center text-caption font-medium text-fg-secondary hover:text-fg whitespace-nowrap transition-colors active:scale-[0.98] shrink-0";

export function HeaderToolbar() {
  const router = useRouter();
  const currentView = useUiShellStore((state) => state.currentView);
  const openPanel = usePanelStore((state) => state.openPanel);
  const songCount = usePlaylistStore((state) => state.songs.length);
  const neteaseUser = useUserAccountStore((state) => state.neteaseUser);
  const openManagementModal = useSourceConfigStore((state) => state.openManagementModal);
  // 两档断点的数字来历见 headerBreakpoints.ts（由「岛要居中」这条要求倒推）
  const isCompactHeader = useMediaQuery(HEADER_COMPACT_QUERY);
  const isVeryNarrow = useMediaQuery(HEADER_ICON_ONLY_QUERY);
  // 更窄时右侧四个入口由导航岛的「更多」菜单承接，这里不再渲染，避免被挤出屏幕
  const isCollapsed = useMediaQuery(HEADER_COLLAPSE_QUERY);
  const isPhone = useMediaQuery(HEADER_PHONE_QUERY);

  return (
    <motion.header
      initial={{ opacity: 0, y: -8 }}
      animate={{
        opacity: currentView === "home" ? 1 : 0,
        y: currentView === "home" ? 0 : -8,
      }}
      transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
      className="absolute top-0 left-0 right-0 z-50 pt-3 pb-3 px-4 md:px-6 select-none font-sans antialiased pointer-events-none"
      style={{ willChange: "transform, opacity" }}
    >
      <div className="relative flex items-center max-w-[1800px] mx-auto w-full min-h-[44px] pointer-events-auto">
        {/* 左侧栏: 徽标 + 音乐库入口（点击进入曲库）。
            左右两栏都用 flex-1（basis 0）等分剩余空间，而**不是** shrink-0：
            只有两栏等宽，夹在中间的岛才落在窗口中线上。
            若左右各自按内容宽度（左 ~141、右 ~446），岛就只在「剩余空间」里居中，
            中心会固定左偏 (右宽−左宽)/2 —— 1780px 窗口下实测偏 152px，肉眼很明显。
            两侧 flex 项的 min-width 默认是 min-content，所以窄到放不下时
            会自动退回「在剩余空间里居中」，此时仍有各自的 min-content 兜底。 */}
        <div className="flex-1 flex items-center justify-start z-10">
          {/* data-canto-home-logo：开屏退场时徽标飞到这里，与小 logo 重合 */}
          <button
            type="button"
            data-canto-home-logo
            onClick={() => router.push("/data-manager")}
            title="打开音乐库"
            aria-label="打开音乐库"
            className={`${PILL_CLASS} gap-2 ${isPhone ? "px-1.5" : "px-3"}`}
          >
            <Logo size={22} className="shrink-0" />
            <div className="flex items-baseline gap-1.5 min-w-0">
              {!isPhone && (
                <span className="text-body font-semibold text-fg tracking-tight leading-none whitespace-nowrap">
                  音乐库
                </span>
              )}
              {!isCompactHeader && (
                <span className="text-caption text-fg-tertiary leading-none whitespace-nowrap">
                  {songCount > 0 ? `${songCount} 首歌曲` : "多平台云音乐已就绪"}
                </span>
              )}
            </div>
          </button>
        </div>

        {/* 中间栏: 悬浮玻璃岛。
            不回到 absolute left-1/2：绝对定位使它脱离文档流、与右侧集群互不让位，
            只要 岛右缘 > 右集群左缘 就必然重叠（实测 1280 重叠 180px、1024 重叠 162px，
            且「音源管理」按钮会被别的按钮盖住点不到）。留在文档流里由布局引擎保证永不重叠，
            居中则交给上面两栏的 flex-1 等宽来完成。 */}
        <div className="shrink-0 flex justify-center items-center z-20 pointer-events-auto px-2">
          <AppleUnifiedNavIsland />
        </div>

        {/* 右侧栏: AI 找歌 + 音源管理 + 多平台账号胶囊 + 管理曲库（等宽见左侧栏注释） */}
        <div className="flex-1 flex items-center justify-end gap-2.5 z-10">
          {!isCollapsed && (
            <>
              {/* AI 找歌助手入口（窄屏只留图标） */}
              <button
                type="button"
                onClick={() => openPanel("aiAgent")}
                className={`${PILL_CLASS} ${
                  isVeryNarrow ? "w-9 justify-center px-0" : "px-3 gap-1.5"
                }`}
                title="AI 找歌助手"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {!isVeryNarrow && <span>AI 找歌</span>}
              </button>

              {/* 音源管理中心入口（窄屏只留图标） */}
              <button
                type="button"
                onClick={() => openManagementModal()}
                className={`${PILL_CLASS} ${
                  isVeryNarrow ? "w-9 justify-center px-0" : "px-3 gap-1.5"
                }`}
                title="音源"
              >
                <Radio className="w-3.5 h-3.5" />
                {!isVeryNarrow && <span>音源管理</span>}
              </button>

              {/* 多平台账号（窄屏只留头像） */}
              <button
                type="button"
                onClick={() => openPanel("accountCenter")}
                className={`${PILL_CLASS} ${
                  isVeryNarrow ? "w-9 justify-center px-0" : "px-3 gap-2"
                }`}
                title="多平台账号与云端资产"
              >
                {neteaseUser.avatarUrl ? (
                  <div className="relative w-5 h-5 rounded-full overflow-hidden border border-line-strong shrink-0">
                    <Image src={neteaseUser.avatarUrl} alt="Avatar" fill className="object-cover" />
                  </div>
                ) : (
                  <UserRound className="w-3.5 h-3.5" />
                )}
                {!isVeryNarrow && (
                  <>
                    <span className="max-w-[120px] truncate">
                      {neteaseUser.nickname || "登录云音乐"}
                    </span>
                    {neteaseUser.isVip && (
                      <span className="px-1.5 rounded-control border border-line-strong text-fg-tertiary shrink-0">
                        VIP
                      </span>
                    )}
                  </>
                )}
              </button>

              {/* 管理曲库（窄屏只留图标） */}
              <motion.a
                href="/data-manager"
                onClick={(event) => {
                  if (
                    event.button !== 0 ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                  ) {
                    return;
                  }
                  event.preventDefault();
                  router.push("/data-manager");
                }}
                className={`${PILL_CLASS} ${
                  isVeryNarrow ? "w-9 justify-center px-0" : "px-3.5 gap-1.5"
                }`}
                title="导入与管理曲库"
              >
                <Plus className="w-3.5 h-3.5" />
                {!isVeryNarrow && <span>管理曲库</span>}
              </motion.a>
            </>
          )}
        </div>
      </div>
    </motion.header>
  );
}
