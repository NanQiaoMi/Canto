export interface CUERem {
  title?: string;
  performer?: string;
  file?: string;
  tracks: CUETrack[];
}

export interface CUETrack {
  number: number;
  type: string;
  title?: string;
  performer?: string;
  indices: CUEIndex[];
}

export interface CUEIndex {
  number: number;
  minutes: number;
  seconds: number;
  frames: number;
}

export interface ParsedCUE {
  title?: string;
  performer?: string;
  file?: string;
  /** Number of FILE entries; cutting supports exactly one. */
  fileCount?: number;
  tracks: CUETrack[];
  totalDuration: number;
}

export const parseCUEIndex = (indexStr: string): CUEIndex | null => {
  const match = indexStr.match(/^(\d+)\s+(\d+):(\d+):(\d+)$/);
  if (!match) return null;

  return {
    number: parseInt(match[1], 10),
    minutes: parseInt(match[2], 10),
    seconds: parseInt(match[3], 10),
    frames: parseInt(match[4], 10),
  };
};

/** CUE sheets carry no encoding; Chinese rips are usually GBK, newer ones UTF-8 or UTF-16. */
export const decodeCUE = (bytes: ArrayBuffer): string => {
  const head = new Uint8Array(bytes.slice(0, 2));
  if (head[0] === 0xff && head[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (head[0] === 0xfe && head[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("gb18030").decode(bytes);
  }
};

const unquote = (value: string): string => value.trim().replace(/^"(.*)"$/, "$1");

export const parseCUEFile = (content: string): ParsedCUE | null => {
  const lines = content.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/);

  let title: string | undefined;
  let performer: string | undefined;
  let file: string | undefined;
  let fileCount = 0;
  const tracks: CUETrack[] = [];

  let currentTrack: CUETrack | null = null;

  for (const line of lines) {
    const trimmedLine = line.trim();

    const text = trimmedLine.match(/^(TITLE|PERFORMER)\s+(.+)$/i);
    if (text) {
      const value = unquote(text[2]);
      if (text[1].toUpperCase() === "TITLE") {
        if (currentTrack) currentTrack.title = value;
        else title = value;
      } else if (currentTrack) currentTrack.performer = value;
      else performer = value;
    } else if (/^FILE\s/i.test(trimmedLine)) {
      const match = trimmedLine.match(/^FILE\s+(.+?)(?:\s+\w+)?$/i);
      if (match) {
        file ??= unquote(match[1]);
        fileCount += 1;
      }
    } else if (/^TRACK\s/i.test(trimmedLine)) {
      const match = trimmedLine.match(/^TRACK\s+(\d+)\s+(.+)$/i);
      if (match) {
        if (currentTrack) {
          tracks.push(currentTrack);
        }
        currentTrack = {
          number: parseInt(match[1], 10),
          type: match[2],
          indices: [],
        };
      }
    } else if (/^INDEX\s/i.test(trimmedLine)) {
      const match = trimmedLine.match(/^INDEX\s+(\d+)\s+(.+)$/i);
      if (match && currentTrack) {
        const index = parseCUEIndex(`0 ${match[2]}`);
        if (index) {
          currentTrack.indices.push({
            number: parseInt(match[1], 10),
            minutes: index.minutes,
            seconds: index.seconds,
            frames: index.frames,
          });
        }
      }
    }
  }

  if (currentTrack) {
    tracks.push(currentTrack);
  }

  const totalDuration = calculateTotalDuration(tracks);

  return {
    title,
    performer,
    file,
    fileCount,
    tracks,
    totalDuration,
  };
};

/** Start of the last track: the sheet itself does not say where the audio ends. */
export const calculateTotalDuration = (tracks: CUETrack[]): number =>
  tracks.length === 0 ? 0 : getTrackStart(tracks[tracks.length - 1]);

export const indexToSeconds = (index: CUEIndex): number => {
  return index.minutes * 60 + index.seconds + index.frames / 75;
};

export const secondsToTime = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
};

/** Music starts at INDEX 01; INDEX 00 only marks the gap that belongs to the previous track. */
export const getTrackStart = (track: CUETrack): number => {
  const index = track.indices.find((item) => item.number === 1) ?? track.indices[0];
  return index ? indexToSeconds(index) : 0;
};

/** Seconds until the next track, or 0 for the last one (it runs to the end of the audio). */
export const getTrackDuration = (track: CUETrack, nextTrack?: CUETrack): number =>
  nextTrack ? getTrackStart(nextTrack) - getTrackStart(track) : 0;

export const generateTrackList = (
  parsedCUE: ParsedCUE
): Array<{
  trackNumber: number;
  title: string;
  performer: string;
  startTime: number;
  duration: number;
}> => {
  const trackList: Array<{
    trackNumber: number;
    title: string;
    performer: string;
    startTime: number;
    duration: number;
  }> = [];

  for (let i = 0; i < parsedCUE.tracks.length; i++) {
    const track = parsedCUE.tracks[i];
    const nextTrack = parsedCUE.tracks[i + 1];

    const startTime = getTrackStart(track);
    const duration = getTrackDuration(track, nextTrack);

    trackList.push({
      trackNumber: track.number,
      title: track.title || `Track ${track.number}`,
      performer: track.performer || parsedCUE.performer || "Unknown Artist",
      startTime,
      duration,
    });
  }

  return trackList;
};

export const validateCUEFile = (content: string): { valid: boolean; error?: string } => {
  if (!content || content.trim().length === 0) {
    return { valid: false, error: "文件是空的" };
  }

  const parsed = parseCUEFile(content);

  if (!parsed) {
    return { valid: false, error: "无法解析" };
  }

  if (parsed.tracks.length === 0) {
    return { valid: false, error: "没有找到音轨" };
  }

  if ((parsed.fileCount ?? 0) > 1) {
    return { valid: false, error: "它对应多个音频文件，目前只支持单个整轨" };
  }

  for (const [i, track] of parsed.tracks.entries()) {
    if (track.indices.length === 0) {
      return { valid: false, error: `第 ${track.number} 轨没有起始时间` };
    }
    if (i > 0 && getTrackStart(track) <= getTrackStart(parsed.tracks[i - 1])) {
      return { valid: false, error: `第 ${track.number} 轨的起始时间不晚于上一轨` };
    }
  }

  return { valid: true };
};

export const formatTrackInfo = (track: {
  trackNumber: number;
  title: string;
  performer: string;
  startTime: number;
  duration: number;
}): string => {
  return `[${track.trackNumber.toString().padStart(2, "0")}] ${track.title} - ${track.performer} (${secondsToTime(track.startTime)}) [${secondsToTime(track.duration)}]`;
};
