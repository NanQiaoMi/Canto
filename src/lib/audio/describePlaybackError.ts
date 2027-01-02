import { MISSING_AUDIO_SOURCE_HELP_TEXT } from "@/lib/audio/playableAudioSource";
import type { AudioError } from "@/store/audioStore";

/** 播放器抛出的原始错误是英文，界面只给中文说明；原文仍在控制台可查 */
export function describePlaybackError(error: AudioError): string {
  const isReadable = /[\u4e00-\u9fff]/.test(error.message);
  if (error.type === "network") {
    return isReadable ? `${error.message}：请检查网络连接后重试` : "网络连接有问题，请检查后重试";
  }
  if (error.type === "load") {
    const reason = isReadable ? error.message : "这首歌的音频无法播放";
    return reason.includes(MISSING_AUDIO_SOURCE_HELP_TEXT)
      ? reason
      : `${reason}：${MISSING_AUDIO_SOURCE_HELP_TEXT}`;
  }
  return isReadable ? error.message : "播放失败，请重试或更换音源";
}
