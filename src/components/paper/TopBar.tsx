"use client";

import React, { useEffect, useRef, useState } from "react";
import { openStorage } from "@/store/actions/storageActions";
import { usePanelStore } from "@/store/panelStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { useSourceConfigStore } from "@/store/sourceConfigStore";
import { useUserAccountStore } from "@/store/userAccountStore";
import { useGestureSettingsStore } from "@/store/gestureSettingsStore";
import { useRouteTravel } from "@/hooks/useRouteTravel";
import { useDayNight } from "@/hooks/useDayNight";
import { useModKeyLabel } from "@/hooks/useModKeyLabel";
import { useIsTouch } from "@/hooks/useIsTouch";
import { Logo } from "@/components/layout/Logo";
import { AwardNote } from "./AwardNote";
import { PaperIcon } from "./icons";
import { DISCOVER_MENU, TOOLS_MENU, type MenuEntry, type MenuTarget } from "./topBarMenus";
import styles from "./TopBar.module.css";

type MenuId = "discover" | "tools" | "settings";

export interface TopBarProps {
  /** 当前页面，决定哪一项下面有专色线 */
  page: "home" | "player" | "library";
}

/** 全站共用的顶栏：纯文字，直接写在页面上，没有悬浮胶囊。 */
export function TopBar({ page }: TopBarProps) {
  const travel = useRouteTravel();
  const openPanel = usePanelStore((state) => state.openPanel);
  const setCurrentView = useUiShellStore((state) => state.setCurrentView);
  const isFullscreen = useUiShellStore((state) => state.fullscreenSurface === "panel");
  const toggleFullscreen = useUiShellStore((state) => state.toggleFullscreen);
  const openManagementModal = useSourceConfigStore((state) => state.openManagementModal);
  const nickname = useUserAccountStore((state) => state.neteaseUser?.nickname);
  const gestureOn = useGestureSettingsStore((state) => state.enabled);
  const isTouch = useIsTouch();
  const toggleGesture = useGestureSettingsStore((state) => state.toggleEnabled);
  const { isNight, toggle: toggleDayNight } = useDayNight();
  const searchShortcut = useModKeyLabel("K");

  const [menu, setMenu] = useState<MenuId | null>(null);
  const rootRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (menu === null) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setMenu(null);
    };
    // 捕获阶段截住：这一下 Esc 只收菜单，不会顺带返回首页
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setMenu(null);
      rootRef.current?.querySelector<HTMLElement>(`[data-menu="${menu}"]`)?.focus();
    };
    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [menu]);

  const goHome = () => {
    setMenu(null);
    setCurrentView("home");
    if (page === "library") travel("/");
  };

  const open = (target: MenuTarget) => {
    setMenu(null);
    if ("panel" in target) openPanel(target.panel);
    else if ("sources" in target) openManagementModal("matrix");
    else if ("storage" in target) openStorage(target.storage);
    else if (target.run === "fullscreen") void toggleFullscreen();
    else if (target.run === "gesture") toggleGesture();
    else toggleDayNight();
  };

  const settingsMenu: MenuEntry[] = [
    {
      label: isNight ? "切到白天" : "切到夜间",
      desc: isNight ? "浅色纸面" : "深棕灰底，晚上不刺眼",
      target: { run: "dayNight" },
    },
    {
      label: isFullscreen ? "退出全屏" : "全屏",
      desc: "铺满整个屏幕",
      target: { run: "fullscreen" },
    },
    {
      label: gestureOn ? "关闭隔空手势" : "隔空手势",
      desc: "对着摄像头挥手切歌、调音量",
      target: { run: "gesture" },
    },
    ...(isTouch
      ? []
      : [
          {
            label: "键盘快捷键",
            desc: "看有哪些按键，也能改成顺手的",
            target: { panel: "keyboardShortcuts" as const },
          },
        ]),
    { label: "偏好设置", desc: "想调什么都在这里，能搜", target: { panel: "settings" } },
  ];
  const entries =
    menu === "discover" ? DISCOVER_MENU : menu === "tools" ? TOOLS_MENU : settingsMenu;

  const menuButton = (id: MenuId, label: string) => (
    <button
      type="button"
      data-menu={id}
      aria-expanded={menu === id}
      onClick={() => setMenu(menu === id ? null : id)}
      className={styles.link}
    >
      {label}
    </button>
  );

  // 单独一个元素，换页时才能从旧的那项滑到新的那项
  const currentLine = <i data-fly="tab" aria-hidden="true" className={styles.current} />;

  return (
    <header
      ref={rootRef}
      data-fly="bar"
      className={`paper ${styles.top}`}
      data-page={page}
      data-menu-open={menu !== null || undefined}
    >
      <div className={styles.row}>
        {/* data-canto-home-logo：开屏退场时徽标和 CANTO 飞到这里 */}
        <button
          type="button"
          data-canto-home-logo
          onClick={() => goHome()}
          aria-label="回到首页"
          className={styles.brand}
        >
          <Logo size={36} />
          <span>CANTO</span>
        </button>

        <nav aria-label="主导航" className={styles.nav}>
          <button
            type="button"
            aria-current={page === "home" ? "page" : undefined}
            onClick={() => goHome()}
            className={styles.link}
          >
            首页
            {page === "home" && currentLine}
          </button>
          <button
            type="button"
            aria-current={page === "library" ? "page" : undefined}
            onClick={() => {
              setMenu(null);
              if (page !== "library") travel("/data-manager");
            }}
            className={styles.link}
          >
            曲库
            {page === "library" && currentLine}
          </button>
          {menuButton("discover", "发现")}
          {menuButton("tools", "工具")}
        </nav>

        <AwardNote />

        <div className={styles.right}>
          <button
            type="button"
            data-panel-prefetch="search"
            onClick={() => open({ panel: "search" })}
            aria-label="搜索"
            title={page === "library" ? "搜索" : `搜索 (${searchShortcut})`}
            className={styles.search}
          >
            <PaperIcon name="search" size={18} />
            <span>搜歌曲、歌手</span>
          </button>
          <button
            type="button"
            data-panel-prefetch="accountCenter"
            onClick={() => open({ panel: "accountCenter" })}
            title="多平台账号与云端歌单"
            className={`${styles.link} ${styles.account}`}
          >
            {nickname || "账号"}
          </button>
          {menuButton("settings", "设置")}
        </div>
      </div>

      {menu !== null && (
        <div className={styles.sheet} data-testid="top-sheet">
          {entries.map((entry) => (
            <button
              key={entry.label}
              type="button"
              data-panel-prefetch={"panel" in entry.target ? entry.target.panel : undefined}
              onClick={() => open(entry.target)}
              className={styles.entry}
            >
              <b className="word-line">{entry.label}</b>
              <span>{entry.desc}</span>
            </button>
          ))}
        </div>
      )}
    </header>
  );
}
