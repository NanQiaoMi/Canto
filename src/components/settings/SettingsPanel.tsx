"use client";

import React, { useState } from "react";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { BarSlider, SideSheet, SwitchRow, Word, sheetStyles } from "@/components/paper/SideSheet";
import { useDayNight } from "@/hooks/useDayNight";
import { pauseWhenAway, setPauseWhenAway } from "@/lib/playback/pauseWhenAway";
import { visualPack } from "@/lib/visualization/visualPack";
import { showToast } from "@/store/actions/uiActions";
import { useAudioStore } from "@/store/audioStore";
import { usePlayerStore } from "@/store/playerStore";
import { usePanelStore, type PanelName } from "@/store/panelStore";
import { useRecommendationStore } from "@/store/recommendationStore";
import { useUiShellStore } from "@/store/uiShellStore";
import { SettingsSearchResults, matchesSetting, searchElsewhere } from "./SettingsSearchResults";

interface SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenEQ: () => void;
  onOpenVisualSettings?: () => void;
}

const PAUSE_NOTE = "切到别的标签页或最小化就停下，回来接着放";
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

interface Setting {
  /** 界面上看不到、但会有人拿来搜的词 */
  keywords: string;
  label: string;
  note?: string;
  render: () => React.ReactNode;
}

function LinkRow({ label, note, onOpen }: { label: string; note: string; onOpen: () => void }) {
  return (
    <div className={sheetStyles.row}>
      <div className={sheetStyles.text}>
        <b className={sheetStyles.name}>{label}</b>
        <span className={sheetStyles.note}>{note}</span>
      </div>
      <Word aria-label={`打开${label}`} onClick={onOpen}>
        打开
      </Word>
    </div>
  );
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  isOpen,
  onClose,
  onOpenEQ,
  onOpenVisualSettings: _onOpenVisualSettings,
}) => {
  // S6-4: 音量/静音/倍速读 playerStore（audioStore 同名字段仅为兼容投影）
  const volume = usePlayerStore((state) => state.volume);
  const setVolume = usePlayerStore((state) => state.setVolume);
  const playbackRate = usePlayerStore((state) => state.playbackRate);
  const setPlaybackRate = usePlayerStore((state) => state.setPlaybackRate);
  const isMuted = usePlayerStore((state) => state.isMuted);
  const toggleMute = usePlayerStore((state) => state.toggleMute);
  const bassBoost = useAudioStore((state) => state.bassBoost);
  const setBassBoost = useAudioStore((state) => state.setBassBoost);
  const trebleBoost = useAudioStore((state) => state.trebleBoost);
  const setTrebleBoost = useAudioStore((state) => state.setTrebleBoost);
  const vocalEnhance = useAudioStore((state) => state.vocalEnhance);
  const setVocalEnhance = useAudioStore((state) => state.setVocalEnhance);
  const surroundSound = useAudioStore((state) => state.surroundSound);
  const setSurroundSound = useAudioStore((state) => state.setSurroundSound);
  const stereoEnhance = useAudioStore((state) => state.stereoEnhance);
  const setStereoEnhance = useAudioStore((state) => state.setStereoEnhance);

  const openPanel = usePanelStore((state) => state.openPanel);
  const setCurrentView = useUiShellStore((state) => state.setCurrentView);
  const onlineSupplementEnabled = useRecommendationStore(
    (state) => state.onlineSupplementEnabled ?? true
  );
  const setOnlineSupplementEnabled = useRecommendationStore(
    (state) => state.setOnlineSupplementEnabled
  );
  const { isNight, toggle: toggleDayNight } = useDayNight();
  const [search, setSearch] = useState("");
  const pausesWhenAway = pauseWhenAway.use();
  const hasVisuals = visualPack.use();

  const effect = (
    label: string,
    keywords: string,
    value: number,
    onChange: (value: number) => void
  ): Setting => ({
    label,
    keywords: `声音 effects ${keywords}`,
    render: () => (
      <BarSlider label={label} value={value} display={`${value}%`} onChange={onChange} />
    ),
  });
  const link = (label: string, note: string, keywords: string, onOpen: () => void): Setting => ({
    label,
    note,
    keywords,
    render: () => (
      <LinkRow
        label={label}
        note={note}
        onOpen={() => {
          onClose();
          onOpen();
        }}
      />
    ),
  });
  const panel = (name: PanelName) => () => openPanel(name);

  const groups: { title: string; settings: Setting[] }[] = [
    {
      title: "声音",
      settings: [
        {
          label: "音量",
          keywords: "volume audio",
          render: () => (
            <>
              <BarSlider
                label="音量"
                max={1}
                step={0.01}
                value={isMuted ? 0 : volume}
                display={isMuted ? "静音" : `${Math.round(volume * 100)}%`}
                onChange={(value) => {
                  if (isMuted) toggleMute();
                  setVolume(value);
                }}
              />
            </>
          ),
        },
        {
          label: "静音",
          keywords: "音量 volume mute",
          render: () => <SwitchRow label="静音" checked={isMuted} onChange={toggleMute} />,
        },
        {
          label: "播放速度",
          keywords: "倍速 原速 playback speed rate",
          render: () => (
            <>
              <BarSlider
                label="播放速度"
                min={0.5}
                max={2}
                step={0.05}
                value={playbackRate}
                display={`${Number(playbackRate.toFixed(2))}x`}
                onChange={setPlaybackRate}
              />
              <div className="flex flex-wrap gap-x-5 pb-2 md:pl-[150px]">
                {SPEEDS.map((speed) => {
                  const isActive = Math.abs(playbackRate - speed) < 0.01;
                  return (
                    <button
                      key={speed}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setPlaybackRate(speed)}
                      className={`border-b-[3px] py-0.5 tabular-nums ${
                        isActive
                          ? "border-spot font-bold text-ink"
                          : "border-transparent text-soft hover:text-ink"
                      }`}
                    >
                      {speed}x
                    </button>
                  );
                })}
              </div>
            </>
          ),
        },
      ],
    },
    {
      title: "音效",
      settings: [
        effect("重低音", "增强 bass", bassBoost, setBassBoost),
        effect("高音", "透亮 treble", trebleBoost, setTrebleBoost),
        effect("人声", "凸显 vocal", vocalEnhance, setVocalEnhance),
        effect("空间环绕", "surround", surroundSound, setSurroundSound),
        effect("立体声展宽", "stereo", stereoEnhance, setStereoEnhance),
        link("均衡器", "十段调节和预设", "eq 声音 预设", onOpenEQ),
      ],
    },
    {
      title: "播放",
      settings: [
        {
          label: "离开页面时暂停",
          note: PAUSE_NOTE,
          keywords: "失焦 自动暂停 切走 最小化 pause",
          render: () => (
            <SwitchRow
              label="离开页面时暂停"
              note={PAUSE_NOTE}
              checked={pausesWhenAway}
              onChange={(isOn) => {
                if (!setPauseWhenAway(isOn))
                  showToast("这次有效，但没记下来，浏览器给的空间满了", "error");
              }}
            />
          ),
        },
        {
          label: "每日推荐联网补充",
          note: "从账号的每日推荐、公开榜单和同歌手里找；关掉后只用曲库和歌单里的歌",
          keywords: "在线 recommendation online",
          render: () => (
            <SwitchRow
              label="每日推荐联网补充"
              note="从账号的每日推荐、公开榜单和同歌手里找；关掉后只用曲库和歌单里的歌"
              checked={onlineSupplementEnabled}
              onChange={setOnlineSupplementEnabled}
            />
          ),
        },
      ],
    },
    {
      title: "界面与操作",
      settings: [
        {
          label: "夜间",
          keywords: "白天 深色 浅色 主题 暗色 dark light theme",
          render: () => (
            <SwitchRow
              label="夜间"
              note="深棕灰底，晚上不刺眼"
              checked={isNight}
              onChange={toggleDayNight}
            />
          ),
        },
        link("歌词样式", "字体、排版和动效", "lyrics 显示", panel("lyricSettings")),
        ...(hasVisuals
          ? [
              link("全屏可视化", "跟着音乐动的画面", "visual 舞台", () =>
                setCurrentView("visualization")
              ),
            ]
          : []),
        link("唱片架", "把歌单当唱片一张张抽出来看", "3d shelf 歌单", panel("shelf3D")),
        link("隔空手势", "用摄像头切歌、调音量", "gesture hand 交互", panel("gestureSettings")),
        link("键盘快捷键", "查看和修改", "keyboard shortcut 交互", panel("keyboardShortcuts")),
      ],
    },
  ];

  const keyword = search.trim();
  const shown = groups
    .map(({ title, settings }) => ({
      title,
      settings: settings.filter(
        (item) =>
          !keyword ||
          matchesSetting(keyword, `${title} ${item.label} ${item.note ?? ""} ${item.keywords}`)
      ),
    }))
    .filter((group) => group.settings.length > 0);
  const elsewhere = searchElsewhere(
    keyword,
    hasVisuals,
    new Set(shown.flatMap((group) => group.settings.map((item) => item.label)))
  );

  return (
    <SideSheet isOpen={isOpen} onClose={onClose} title="设置">
      <input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="找一项设置，别的面板里的也能找到"
        aria-label="找一项设置"
        className={`${sheetStyles.field} mt-5 shrink-0`}
      />
      <div className={`${sheetStyles.body} custom-scrollbar pb-6`}>
        {shown.map((group) => (
          <section key={group.title} aria-label={group.title}>
            <h3 className={sheetStyles.group}>{group.title}</h3>
            {group.settings.map((item) => (
              <React.Fragment key={item.label}>{item.render()}</React.Fragment>
            ))}
          </section>
        ))}
        <SettingsSearchResults results={elsewhere} onLeave={onClose} />
        {shown.length + elsewhere.length === 0 && (
          <EmptyNote
            art="lens"
            title={`没有叫「${keyword}」的设置`}
            hint="换个说法试试，别的面板里的设置也能在这里找到。"
          />
        )}
        <p className="mt-8 text-soft">Canto 0.2</p>
      </div>
    </SideSheet>
  );
};
