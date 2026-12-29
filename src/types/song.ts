export interface Song {
  id: string;
  title: string;
  artist: string;
  album?: string;
  duration: number;
  cover?: string;
  source: "local" | "upload" | "recommendation" | string;
  audioUrl?: string;
  lyrics?: string;
  translationLyrics?: string;
  transliterationLyrics?: string;
  genre?: string;
  year?: number;
  trackNumber?: number;
  playCount?: number;
  addedAt?: number;
  filePath?: string;
  fileSize?: number;
  sampleRate?: number;
  bitRate?: number;
  format?: string;
  bpm?: number;
  key?: string;
  /** 搜索聚合时挂载的同曲目备用在线音源（仅运行时展示，不落盘）。 */
  alternateSources?: Song[];
}

export interface Playlist {
  id: string;
  title: string;
  cover?: string;
  songs: Song[];
  description?: string;
  createdAt?: number;
  updatedAt?: number;
  /** 从平台导入的歌单记着出处，之后可以更新 */
  origin?: { platform: string; id: string; via: "account" | "link" };
}

export type HealthIssueType =
  | "missing_file"
  | "corrupt_file"
  | "missing_metadata"
  | "missing_cover"
  | "missing_lyrics"
  | "duplicate"
  | "low_quality"
  | "unsupported_format"
  | "corrupted_file"
  | "oversized_cover"
  | "missing-metadata"
  | "missing-cover"
  | "missing-lyrics"
  | "corrupted-file"
  | "low-quality"
  | "unknown-format";
