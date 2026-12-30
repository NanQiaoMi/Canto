export interface ShortcutBinding {
  id: string;
  label: string;
  category: string;
  keys: string[];
  /** 名字说不清的才补一句，不重复名字；没有就留空 */
  description: string;
}

export const DEFAULT_SHORTCUTS: ShortcutBinding[] = [
  {
    id: "play-pause",
    label: "播放或暂停",
    category: "播放控制",
    keys: ["Space"],
    description: "",
  },
  {
    id: "seek-back-5",
    label: "快退 5 秒",
    category: "播放控制",
    keys: ["ArrowLeft"],
    description: "",
  },
  {
    id: "seek-forward-5",
    label: "快进 5 秒",
    category: "播放控制",
    keys: ["ArrowRight"],
    description: "",
  },
  {
    id: "seek-back-10",
    label: "快退 10 秒",
    category: "播放控制",
    keys: ["Shift+ArrowLeft"],
    description: "",
  },
  {
    id: "seek-forward-10",
    label: "快进 10 秒",
    category: "播放控制",
    keys: ["Shift+ArrowRight"],
    description: "",
  },
  {
    id: "vol-up",
    label: "调高音量",
    category: "音量控制",
    keys: ["ArrowUp"],
    description: "每次 5%",
  },
  {
    id: "vol-down",
    label: "调低音量",
    category: "音量控制",
    keys: ["ArrowDown"],
    description: "每次 5%",
  },
  {
    id: "vol-up-more",
    label: "多调高一些",
    category: "音量控制",
    keys: ["Shift+ArrowUp"],
    description: "每次 10%",
  },
  {
    id: "vol-down-more",
    label: "多调低一些",
    category: "音量控制",
    keys: ["Shift+ArrowDown"],
    description: "每次 10%",
  },
  {
    id: "toggle-mute",
    label: "静音",
    category: "音量控制",
    keys: ["Ctrl+M"],
    description: "再按一次恢复",
  },
  {
    id: "favorite",
    label: "喜欢这首歌",
    category: "歌曲操作",
    keys: ["Ctrl+D"],
    description: "再按一次取消",
  },
  {
    id: "cycle-loop",
    label: "换播放顺序",
    category: "歌曲操作",
    // 用 Ctrl+Shift+L 而不是 Ctrl+L：Ctrl+L 已被 HomeView 占用为「⌘L 唤出 3D 歌单架」
    // （导航岛也是这么标的），同一个键绑两处会一次触发两个动作。
    keys: ["Ctrl+Shift+L"],
    description: "顺序、列表循环、单曲循环、随机，按一次换一种",
  },
  {
    id: "next-song",
    label: "下一首",
    category: "歌曲操作",
    keys: ["Ctrl+N"],
    description: "",
  },
  {
    id: "prev-song",
    label: "上一首",
    category: "歌曲操作",
    keys: ["Ctrl+P"],
    description: "",
  },
  {
    id: "open-search",
    label: "搜索",
    category: "界面切换",
    keys: ["Ctrl+K"],
    description: "",
  },
  {
    id: "fullscreen",
    label: "全屏",
    category: "界面切换",
    keys: ["F"],
    description: "再按一次退出",
  },
  {
    id: "fullscreen-lyrics",
    label: "全屏歌词",
    category: "界面切换",
    keys: ["Ctrl+F"],
    description: "再按一次退出",
  },
  {
    id: "escape",
    label: "返回",
    category: "界面切换",
    keys: ["Escape"],
    description: "先关面板，没有面板就回首页",
  },
  {
    id: "toggle-queue",
    label: "唱片架",
    category: "界面切换",
    // Q 与 Ctrl+L 都归这一条（导航岛也把 ⌘L 标为 3D 歌单架）。
    // 原先 Apple3DQueueDrawer 与 HomeView 各自也监听这两个键去开关同一个面板，
    // 同一个键被开关两次会互相抵消，表现为"按了没反应"。
    keys: ["Q", "Ctrl+L"],
    description: "再按一次收起",
  },
  {
    id: "speed-up",
    label: "放快一点",
    category: "播放控制",
    keys: ["="],
    description: "每次 0.25 倍",
  },
  {
    id: "speed-down",
    label: "放慢一点",
    category: "播放控制",
    keys: ["-"],
    description: "每次 0.25 倍",
  },
  {
    id: "speed-reset",
    label: "恢复原速",
    category: "播放控制",
    keys: ["Ctrl+0", "Backspace"],
    description: "",
  },
  { id: "seek-0", label: "跳到开头", category: "播放控制", keys: ["0"], description: "" },
  {
    id: "seek-10",
    label: "跳到 10%",
    category: "播放控制",
    keys: ["1"],
    description: "",
  },
  {
    id: "seek-20",
    label: "跳到 20%",
    category: "播放控制",
    keys: ["2"],
    description: "",
  },
  {
    id: "seek-30",
    label: "跳到 30%",
    category: "播放控制",
    keys: ["3"],
    description: "",
  },
  {
    id: "seek-40",
    label: "跳到 40%",
    category: "播放控制",
    keys: ["4"],
    description: "",
  },
  {
    id: "seek-50",
    label: "跳到 50%",
    category: "播放控制",
    keys: ["5"],
    description: "",
  },
  {
    id: "seek-60",
    label: "跳到 60%",
    category: "播放控制",
    keys: ["6"],
    description: "",
  },
  {
    id: "seek-70",
    label: "跳到 70%",
    category: "播放控制",
    keys: ["7"],
    description: "",
  },
  {
    id: "seek-80",
    label: "跳到 80%",
    category: "播放控制",
    keys: ["8"],
    description: "",
  },
  {
    id: "seek-90",
    label: "跳到 90%",
    category: "播放控制",
    keys: ["9"],
    description: "",
  },
  {
    id: "open-ai-settings",
    label: "打开 AI 设置",
    category: "AI 功能",
    keys: ["Ctrl+Shift+A"],
    description: "",
  },
  {
    id: "toggle-ai-panel",
    label: "开关 AI 设置",
    category: "AI 功能",
    keys: ["Ctrl+I"],
    description: "再按一次收起",
  },
];
