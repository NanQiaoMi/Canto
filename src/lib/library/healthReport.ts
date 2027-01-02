import { isLocalSong } from "@/lib/search/onlineSearch";
import type { HealthIssueType, Song } from "@/types/song";
import { isMissingCover } from "@/utils/placeholderCover";
import { findDuplicates } from "./duplicates";

export type LibraryIssueSeverity = "critical" | "warning" | "info";
export type LibraryIssueAction = "remove" | "edit" | "rescan" | "ignore";

export interface HealthIssue {
  id: string;
  songId: string;
  type: HealthIssueType;
  severity: LibraryIssueSeverity;
  actions: LibraryIssueAction[];
  description: string;
  suggestion: string;
  detectedAt: number;
}

export interface HealthIssueGroup {
  type: HealthIssueType;
  severity: LibraryIssueSeverity;
  actions: LibraryIssueAction[];
  count: number;
  affectedSongIds: string[];
  issues: HealthIssue[];
}

export interface HealthReport {
  totalSongs: number;
  healthySongs: number;
  issuesCount: number;
  issues: HealthIssue[];
  issueGroups: Record<string, HealthIssueGroup>;
  duplicates: { [key: string]: string[] };
  missingMetadata: string[];
  missingCover: string[];
  missingLyrics: string[];
  generatedAt: number;
}

function createIssue(
  songId: string,
  type: HealthIssueType,
  severity: LibraryIssueSeverity,
  actions: LibraryIssueAction[],
  description: string,
  suggestion: string
): HealthIssue {
  return {
    id: `${type}-${songId}`,
    songId,
    type,
    severity,
    actions,
    description,
    suggestion,
    detectedAt: Date.now(),
  };
}

export function buildIssueGroups(issues: HealthIssue[]): Record<string, HealthIssueGroup> {
  return issues.reduce<Record<string, HealthIssueGroup>>((groups, issue) => {
    const existing = groups[issue.type];
    if (!existing) {
      groups[issue.type] = {
        type: issue.type,
        severity: issue.severity,
        actions: issue.actions,
        count: 1,
        affectedSongIds: [issue.songId],
        issues: [issue],
      };
      return groups;
    }

    existing.count += 1;
    existing.affectedSongIds.push(issue.songId);
    existing.issues.push(issue);
    existing.actions = Array.from(new Set([...existing.actions, ...issue.actions]));
    return groups;
  }, {});
}

export const duplicateId = (songId: string): string => `duplicate-${songId}`;

/** 这一组说过「都留着」。以前只记多出来的那几份，所以剩一份没记的也算 */
export const isKeptWhole = (copies: readonly Song[], ignored: ReadonlySet<string>): boolean =>
  copies.filter(({ id }) => !ignored.has(duplicateId(id))).length <= 1;

/** 曲库里缺什么、哪些重复。标过「不用管」的不列 */
export function generateHealthReport(songs: Song[], ignored: readonly string[] = []): HealthReport {
  const skipped = new Set(ignored);
  const issues: HealthIssue[] = [];
  const duplicates: { [key: string]: string[] } = {};
  const missingMetadata: string[] = [];
  const missingCover: string[] = [];
  const missingLyrics: string[] = [];

  songs.forEach((song) => {
    // 网上的歌放的时候才去取地址，没写不算找不到
    if (!song.audioUrl && isLocalSong(song)) {
      issues.push(
        createIssue(
          song.id,
          "missing_file",
          "critical",
          ["rescan", "remove"],
          "找不到音乐文件",
          "重新扫描文件夹，或者删掉它"
        )
      );
    }

    if (!song.title || !song.artist) {
      missingMetadata.push(song.id);
      issues.push(
        createIssue(
          song.id,
          "missing_metadata",
          "warning",
          ["edit", "ignore"],
          "缺歌名或歌手",
          "在曲库里点「编辑」补上"
        )
      );
    }

    if (!Number.isFinite(song.duration) || song.duration <= 0) {
      issues.push(
        createIssue(
          song.id,
          "low_quality",
          "warning",
          ["edit", "rescan", "ignore"],
          "时长不对",
          "重新扫描，或者在曲库里改时长"
        )
      );
    }

    if (isMissingCover(song.cover) || song.cover?.includes("default-cover")) {
      missingCover.push(song.id);
      issues.push(
        createIssue(
          song.id,
          "missing_cover",
          "info",
          ["edit", "ignore"],
          "没有封面",
          "在曲库里点「编辑」加一张"
        )
      );
    } else if (song.cover?.startsWith("data:image/") && song.cover.length > 1_000_000) {
      issues.push(
        createIssue(
          song.id,
          "oversized_cover",
          "warning",
          ["edit", "ignore"],
          "封面太大",
          "换一张小一点的，省地方"
        )
      );
    }

    // 网上的歌词也是放的时候现取的
    if (isLocalSong(song) && !song.lyrics?.trim()) {
      missingLyrics.push(song.id);
      issues.push(
        createIssue(
          song.id,
          "missing_lyrics",
          "info",
          ["edit", "ignore"],
          "没有歌词",
          "点「编辑」贴一份，或者放这首歌时去「找歌词」"
        )
      );
    }
  });

  for (const copies of findDuplicates(songs, () => undefined)) {
    if (isKeptWhole(copies, skipped)) continue;
    const [kept, ...extra] = copies.map(({ id }) => id);
    duplicates[`${copies[0].title}::${copies[0].artist}`] = [kept, ...extra];
    for (const songId of extra) {
      issues.push(
        createIssue(
          songId,
          "duplicate",
          "warning",
          ["remove", "ignore"],
          "歌名和歌手都一样",
          "留一首就够，多的可以删"
        )
      );
    }
  }

  const listed = issues.filter(({ id }) => !skipped.has(id));
  const affectedSongIds = new Set(listed.map((issue) => issue.songId));

  return {
    totalSongs: songs.length,
    healthySongs: Math.max(0, songs.length - affectedSongIds.size),
    issuesCount: listed.length,
    issues: listed,
    issueGroups: buildIssueGroups(listed),
    duplicates,
    missingMetadata,
    missingCover,
    missingLyrics,
    generatedAt: Date.now(),
  };
}
