import { AudioEngine } from "@/lib/audio/AudioEngine";
import { getAudioEffectsManager } from "@/lib/audio/AudioEffectsManager";

export const RECORD_FPS = 30;
/** 画面每秒最多用这么多比特，录之前按它估一分钟多大 */
const VIDEO_BITS = 8_000_000;
export const RECORD_MB_PER_MINUTE = (VIDEO_BITS * 60) / 8 / 1_000_000;

const TYPES = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];

const pickType = () =>
  typeof MediaRecorder === "undefined"
    ? undefined
    : TYPES.find((type) => MediaRecorder.isTypeSupported(type));

export const canRecord = () =>
  pickType() !== undefined && "captureStream" in HTMLCanvasElement.prototype;

export interface StageRecording {
  stop: () => void;
}

/**
 * 录画布和正在听到的声音。声音从最后一级接出来，均衡、音效和音量都算在内；
 * 还没放过歌时没有声音可接，只录画面。
 */
export function recordStage(
  canvas: HTMLCanvasElement,
  onDone: (video: Blob) => void
): StageRecording {
  const mimeType = pickType();
  if (!mimeType) throw new Error("这个浏览器录不了视频，换 Chrome 或 Edge 再试");

  const context = AudioEngine.getInstance().getContext();
  const sound = context?.createMediaStreamDestination() ?? null;
  const effects = getAudioEffectsManager();
  const tracks = [
    ...canvas.captureStream(RECORD_FPS).getTracks(),
    ...(sound?.stream.getAudioTracks() ?? []),
  ];
  const cleanUp = () => {
    effects.setTap(null);
    tracks.forEach((track) => track.stop());
  };

  try {
    if (sound) effects.setTap(sound);
    const recorder = new MediaRecorder(new MediaStream(tracks), {
      mimeType,
      videoBitsPerSecond: VIDEO_BITS,
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = () => {
      cleanUp();
      onDone(new Blob(chunks, { type: "video/webm" }));
    };
    // 每秒交一次，录很久也不会全压在最后
    recorder.start(1000);
    return {
      stop: () => {
        if (recorder.state !== "inactive") recorder.stop();
      },
    };
  } catch (error) {
    cleanUp();
    throw error;
  }
}
