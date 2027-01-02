import type { PanelName } from "@/store/panelStore";

/**
 * PR-4（2026-12）合并重复面板后下线的旧面板名 → 合并后的面板。
 * 面板开合不落盘，旧名只可能来自代码调用（含外部脚本 / 手势命令等动态字符串），
 * panelStore 的动作层统一经 resolvePanelName 映射，传旧名不报错、打开的是合并后的面板。
 * 放在 store 之外，是为了不撑大 panelStore、也不新增 store 间依赖（两条门禁都只降不升）。
 */
export const LEGACY_PANEL_ALIASES = {
  history: "listeningHistory",
  instantMix: "smartMixSession",
  smartRandom: "smartMixSession",
  libraryManager: "dataManager",
  cloudMusic: "dataManager",
  // 2026-12-29：缓存和体检并进曲库的「存储」，统计和成就并进听歌报告
  offlineCache: "dataManager",
  libraryHealth: "dataManager",
  statsAchievements: "dnaJournal",
  // 2027-01-01：「专业模式」的开关去掉，「画面效果」并进「拓展」的可视化
  professionalMode: "professionalTools",
  visualSettings: "extensions",
  // 2027-01-02：颜色只跟封面走，「播放器配色」收掉
  playerSkins: "settings",
  // 2027-01-02：「歌词和封面」并进曲库里的「改信息」
  lyricsCoverEditor: "dataManager",
} as const satisfies Record<string, PanelName>;

export type LegacyPanelName = keyof typeof LEGACY_PANEL_ALIASES;

/** 面板动作可接受的名字：现役面板名，或 PR-4 下线的旧名。 */
export type PanelNameInput = PanelName | LegacyPanelName;

export function resolvePanelName(name: PanelNameInput): PanelName {
  return Object.prototype.hasOwnProperty.call(LEGACY_PANEL_ALIASES, name)
    ? LEGACY_PANEL_ALIASES[name as LegacyPanelName]
    : (name as PanelName);
}
