import type { StoragePlace } from "@/store/actions/storageActions";
import type { PanelName } from "@/store/panelStore";

/** 菜单项要做的事：打开面板、切换页面，或打开音源管理。 */
export type MenuTarget =
  | { panel: PanelName }
  | { sources: true }
  | { storage: StoragePlace }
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
  { label: "情感矩阵", desc: "按心情摆开曲库，圈一片就是歌单", target: { panel: "emotionMatrix" } },
  { label: "听歌报告", desc: "翻一本听歌的小册子", target: { panel: "dnaJournal" } },
  { label: "听歌记录", desc: "最近播放与排行", target: { panel: "listeningHistory" } },
  { label: "音源管理", desc: "去哪里找歌，哪些现在能用", target: { sources: true } },
  { label: "唱片架", desc: "按书脊翻歌单和歌曲", target: { panel: "shelf3D" } },
];

export const TOOLS_MENU: MenuEntry[] = [
  { label: "均衡器", desc: "10 段频段调节", target: { panel: "eq" } },
  { label: "交叉淡入", desc: "把两首歌接成一段", target: { panel: "crossfadeMixer" } },
  { label: "睡眠定时", desc: "定时停止播放", target: { panel: "sleepTimer" } },
  { label: "唱片钟", desc: "唱片当钟面，铺满整屏", target: { panel: "recordClock" } },
  { label: "格式转换", desc: "MP3、WAV、FLAC 互相转", target: { panel: "formatConverter" } },
  { label: "整轨切割", desc: "一整轨切成一首一首", target: { panel: "trackCutter" } },
  { label: "离线缓存", desc: "没有网也能放的歌都在这里", target: { storage: "offline" } },
  { label: "备份恢复", desc: "导出与恢复配置", target: { panel: "backupRestore" } },
  { label: "专业工具", desc: "指纹、DSD 与曲库检查", target: { panel: "professionalTools" } },
];
