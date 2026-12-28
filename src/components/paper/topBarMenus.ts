import type { PanelName } from "@/store/panelStore";
import type { ViewType } from "@/store/uiShellStore";

/** 菜单项要做的事：打开面板、切换页面，或打开音源管理。 */
export type MenuTarget =
  | { panel: PanelName }
  | { view: ViewType }
  | { sources: true }
  | { run: "fullscreen" | "gesture" | "dayNight" };

export interface MenuEntry {
  label: string;
  desc: string;
  target: MenuTarget;
}

export const DISCOVER_MENU: MenuEntry[] = [
  { label: "每日推荐", desc: "按听歌记录推荐", target: { panel: "dailyRecommendation" } },
  { label: "智能歌单", desc: "按规则自动分组", target: { panel: "smartPlaylist" } },
  { label: "智能混音", desc: "按种子或随机生成", target: { panel: "smartMixSession" } },
  { label: "AI 找歌", desc: "说一句话来找歌", target: { panel: "aiAgent" } },
  { label: "情感矩阵", desc: "二维情绪分布", target: { panel: "emotionMatrix" } },
  { label: "听歌报告", desc: "听歌统计与口味", target: { panel: "dnaJournal" } },
  { label: "听歌记录", desc: "最近播放与排行", target: { panel: "listeningHistory" } },
  { label: "音源管理", desc: "解析通道与降级切换", target: { sources: true } },
  { label: "唱片架", desc: "3D 封面浏览", target: { panel: "shelf3D" } },
  { label: "可视化", desc: "全屏音频可视化", target: { view: "visualization" } },
  { label: "歌词设置", desc: "排版、逐字与偏移", target: { panel: "lyricSettings" } },
  { label: "歌词海报", desc: "导出歌词图片", target: { panel: "share" } },
];

export const TOOLS_MENU: MenuEntry[] = [
  { label: "均衡器", desc: "10 段频段调节", target: { panel: "eq" } },
  { label: "交叉淡入", desc: "切歌过渡与节拍", target: { panel: "crossfadeMixer" } },
  { label: "睡眠定时", desc: "定时停止播放", target: { panel: "sleepTimer" } },
  { label: "格式转换", desc: "音频格式转码", target: { panel: "formatConverter" } },
  { label: "整轨切割", desc: "按 CUE 拆分并导出", target: { panel: "trackCutter" } },
  { label: "离线缓存", desc: "本地缓存管理", target: { panel: "offlineCache" } },
  { label: "备份恢复", desc: "导出与恢复配置", target: { panel: "backupRestore" } },
  { label: "专业工具", desc: "指纹、DSD 与曲库检查", target: { panel: "professionalTools" } },
];
