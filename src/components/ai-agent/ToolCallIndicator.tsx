"use client";

import React from "react";
import { Waiting } from "@/components/paper/Waiting";

export interface ToolCallIndicatorProps {
  toolName?: string | null;
}

const STEPS: Record<string, string> = {
  search_songs: "正在找歌",
  play_song: "正在准备播放",
  control_playback: "正在操作播放器",
  set_volume: "正在调音量",
  set_play_mode: "正在改循环方式",
  get_current_playing: "正在看现在放的是什么",
  like_current_song: "正在改「喜欢」",
  add_to_queue: "正在加到「接着放」",
  switch_visualizer: "正在切换画面效果",
  set_sleep_timer: "正在设睡眠定时",
  download_song: "正在加到下载",
  get_lyrics: "正在找歌词",
};

/** AI 现在做到哪一步，用一句话说 */
export const ToolCallIndicator: React.FC<ToolCallIndicatorProps> = ({ toolName }) => (
  <Waiting className="shrink-0 py-3 text-soft">{(toolName && STEPS[toolName]) || "正在想"}</Waiting>
);
