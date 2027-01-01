import type { SettingTarget } from "@/store/actions/settingActions";

export interface SettingPlace {
  /** 面板的大标题；曲库里的页面没有，用 null */
  sheet: string | null;
  /** 告诉人在哪里 */
  where: string;
  target: SettingTarget;
  /** 名字和界面上写的一字不差，后面是会有人拿来搜的词 */
  items: readonly (readonly [label: string, keywords: string])[];
}

/** 设置页以外的各个面板里能调的东西。加了新的设置就在这里补一行，名字写错了测试会报 */
export const SETTING_PLACES: readonly SettingPlace[] = [
  {
    sheet: "歌词",
    where: "歌词样式，方案",
    target: { panel: "lyricSettings", tab: "presets" },
    items: [
      ["方案", "影院 阅读 卡拉ok 歌词样式 预设"],
      ["配色", "霓虹 复古 极简 梦幻 歌词颜色"],
    ],
  },
  {
    sheet: "歌词",
    where: "歌词样式，排版",
    target: { panel: "lyricSettings", tab: "typography" },
    items: [
      ["字体", "衬线 手写 font 歌词"],
      ["字号", "大小 字体大小 歌词 font size"],
      ["行距", "间距 歌词"],
      ["粗细", "加粗 字重 bold 歌词"],
      ["对齐", "居中 左对齐 右对齐 歌词"],
    ],
  },
  {
    sheet: "歌词",
    where: "歌词样式，双语",
    target: { panel: "lyricSettings", tab: "bilingual" },
    items: [
      ["显示译文", "翻译 双语 歌词 translation"],
      ["显示音译", "拼音 罗马音 歌词"],
    ],
  },
  {
    sheet: "歌词",
    where: "歌词样式，效果",
    target: { panel: "lyricSettings", tab: "effects" },
    items: [
      ["颜色", "当前句 其余句 歌词颜色 color"],
      ["文字发光", "光晕 阴影 歌词 glow"],
      ["文字描边", "边框 歌词 stroke"],
    ],
  },
  {
    sheet: "均衡器",
    where: "均衡器",
    target: { panel: "eq" },
    items: [["开着均衡器", "eq 音效 频段 十段"]],
  },
  {
    sheet: "音效",
    where: "音效",
    target: { panel: "soundLooks" },
    items: [
      ["房间", "混响 回声 reverb"],
      ["现场", "混响 演唱会 空间环绕 live"],
      ["隔壁房间", "闷 水下 低音"],
      ["老收音机", "电台 电话 复古 radio"],
      ["更宽", "立体声展宽 环绕 stereo"],
      ["老磁带", "卡带 复古 黑胶 tape"],
    ],
  },
  {
    sheet: "画面效果",
    where: "画面效果",
    target: { panel: "visualSettings" },
    items: [["可视化的画质", "帧率 粒子 fps 性能 省电 卡顿 流畅"]],
  },
  {
    sheet: "隔空手势",
    where: "隔空手势",
    target: { panel: "gestureSettings" },
    items: [
      ["打开隔空手势", "摄像头 gesture 挥手"],
      ["每个手势做什么", "左滑 右滑 握拳 绑定 挥手"],
      ["灵敏度", "手势 太灵敏 不灵敏"],
      ["光标平稳", "手势 抖动 平滑"],
      ["每次调音量", "手势 音量步进"],
      ["用哪个摄像头", "手势 相机 camera"],
      ["手势小窗", "手势 悬浮窗"],
      ["摄像头画面", "手势 预览"],
      ["手的骨架", "手势 手指"],
      ["手指光标", "手势 指针"],
      ["识别详情", "手势 帧率 调试"],
    ],
  },
  {
    sheet: "音源管理",
    where: "音源管理",
    target: { sources: "matrix" },
    items: [
      ["放歌时去哪里找", "音源 抢答 只用洛雪 解析"],
      ["平台和本地音乐", "网易云 qq 酷狗 酷我 汽水 音源 开关"],
    ],
  },
  {
    sheet: "音源管理",
    where: "音源管理，洛雪脚本",
    target: { sources: "lx_scripts" },
    items: [
      ["用洛雪脚本找歌", "lx 洛雪 音质 无损 320k flac"],
      ["添加脚本", "lx 洛雪 自定义源 导入"],
    ],
  },
  {
    sheet: "音源管理",
    where: "音源管理，方案和备份",
    target: { sources: "backup" },
    items: [
      ["现成的方案", "音源 预设"],
      ["备份音源设置", "音源 导出 导入 复制"],
    ],
  },
  {
    sheet: "账号",
    where: "账号",
    target: { panel: "accountCenter" },
    items: [["音乐平台", "登录 退出 账号 扫码 cookie 网易云 qq 酷狗 酷我 汽水"]],
  },
  {
    sheet: "AI 设置",
    where: "AI 设置",
    target: { panel: "aiSettings" },
    items: [["使用 AI", "模型 密钥 api key 人工智能 随意程度 最长回答 温度 temperature"]],
  },
  {
    sheet: "交叉淡入",
    where: "交叉淡入，设置",
    target: { panel: "crossfadeMixer", tab: "settings" },
    items: [
      ["重叠多久", "交叉淡入 过渡 秒 crossfade"],
      ["节拍可以差", "交叉淡入 bpm 过渡"],
      ["声音怎么变", "交叉淡入 曲线 过渡"],
    ],
  },
  {
    sheet: "专业模式",
    where: "专业模式",
    target: { panel: "professionalMode" },
    items: [["打开专业模式", "专业工具 高级 pro"]],
  },
  {
    sheet: null,
    where: "曲库，存储",
    target: { storage: "offline" },
    items: [["同时下几首", "下载 离线 缓存 并发"]],
  },
  {
    sheet: null,
    where: "曲库，存储",
    target: { storage: "autosaved" },
    items: [["自动存下的歌最多占多少", "缓存 空间 离线 上限 大小"]],
  },
  {
    sheet: null,
    where: "曲库，整理",
    target: { storage: "tidy" },
    items: [
      ["曲库有变化时自动看一遍", "整理 巡检 缺封面 缺歌词"],
      ["也看看导入的文件还在不在", "整理 检查 失效"],
      ["多久自动备份一次", "自动备份 留几份 恢复 backup"],
      ["清空设置和记录", "重置 恢复出厂 清除 reset"],
    ],
  },
];
