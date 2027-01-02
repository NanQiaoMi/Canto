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

/** 「音频工具」里的四样。菜单上只列「音频工具」，设置里搜名字能直接打开 */
export const AUDIO_TOOLS: readonly (MenuEntry & { target: { panel: PanelName } })[] = [
  {
    label: "格式转换",
    desc: "MP3、FLAC、WAV、AAC、OGG 互相转",
    target: { panel: "formatConverter" },
  },
  {
    label: "整轨切割",
    desc: "把一整张专辑按 CUE 分割表切成单曲",
    target: { panel: "trackCutter" },
  },
  { label: "DSD 转换", desc: "把 DSF、DFF 转成通用的 WAV", target: { panel: "dsdConverter" } },
  { label: "交叉淡入", desc: "把两首歌接成一段过渡", target: { panel: "crossfadeMixer" } },
];

export const DISCOVER_MENU: MenuEntry[] = [
  { label: "每日推荐", desc: "照你常听的，每天挑一批", target: { panel: "dailyRecommendation" } },
  { label: "智能歌单", desc: "定好条件，合适的歌自己进来", target: { panel: "smartPlaylist" } },
  { label: "智能混音", desc: "挑一首开头，后面自动接着排", target: { panel: "smartMixSession" } },
  { label: "AI 找歌", desc: "说一句话来找歌", target: { panel: "aiAgent" } },
  { label: "情绪矩阵", desc: "按心情摆开曲库，圈一片就是歌单", target: { panel: "emotionMatrix" } },
  { label: "听歌报告", desc: "翻一本听歌的小册子", target: { panel: "dnaJournal" } },
  { label: "听歌记录", desc: "哪天听了什么，哪些放得最多", target: { panel: "listeningHistory" } },
  { label: "音源管理", desc: "去哪里找歌，哪些现在能用", target: { sources: true } },
  { label: "唱片架", desc: "按书脊翻歌单和歌曲", target: { panel: "shelf3D" } },
  { label: "拓展", desc: "可视化这类功能，用得上再添加", target: { panel: "extensions" } },
];

export const TOOLS_MENU: MenuEntry[] = [
  { label: "均衡器", desc: "把低音、人声、高音调到顺耳", target: { panel: "eq" } },
  { label: "音效", desc: "房间、现场、老磁带，换种听法", target: { panel: "soundLooks" } },
  { label: "睡眠定时", desc: "睡着以后自己停", target: { panel: "sleepTimer" } },
  { label: "唱片钟", desc: "唱片当钟面，铺满整屏", target: { panel: "recordClock" } },
  { label: "离线缓存", desc: "没有网也能放的歌都在这里", target: { storage: "offline" } },
  { label: "备份恢复", desc: "歌单和设置存一份，随时能找回来", target: { panel: "backupRestore" } },
  {
    label: "音频工具",
    desc: "转格式、切整轨、做过渡",
    target: { panel: "professionalTools" },
  },
];
