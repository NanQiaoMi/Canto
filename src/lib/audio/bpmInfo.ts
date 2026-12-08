/** 当前真实 BPM 检测器版本标识。 */
export const BPM_DETECTOR_VERSION = "onset-autocorr-v1";

/** 低于该置信度阈值的结果在界面上标注为「低置信度」。 */
export const BPM_LOW_CONFIDENCE_THRESHOLD = 0.35;

/** 单首歌的节拍检测结果（持久化在 crossfadeStore 的 bpmDatabase 里）。 */
export interface BPMInfo {
  songId: string;
  bpm: number;
  key?: string;
  confidence: number;
  timestamp: number;
  /**
   * 产生这条结果的检测器版本。旧版本的「分析」按钮写入的是随机数且没有这个字段，
   * 界面只信任带检测器版本的记录；旧记录保留不删（不破坏持久化格式），等真实检测重算覆盖。
   */
  detector?: string;
}

/** 只有真实检测器写入的 BPM 才可信。 */
export function isDetectedBPM(info: BPMInfo | undefined): info is BPMInfo & { detector: string } {
  return !!info && typeof info.detector === "string" && info.detector.length > 0;
}

/** 判断已检测的 BPM 结果是否属于低置信度。 */
export function isLowConfidenceBPM(info: BPMInfo | undefined): boolean {
  if (!isDetectedBPM(info)) return false;
  return info.bpm <= 0 || info.confidence < BPM_LOW_CONFIDENCE_THRESHOLD;
}
