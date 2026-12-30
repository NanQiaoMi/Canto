export const DEFAULT_DURATION_TOLERANCE_SECONDS = 1;

export interface AudioFileFingerprint {
  fileName: string;
  fileSize: number;
  duration: number;
}

export interface StoredMusicFingerprintSource {
  fileName?: string;
  fileSize?: number;
  fileData?: { byteLength?: number } | null;
  duration?: number;
}

export type DuplicateMatchOrigin = "library" | "batch";

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  origin?: DuplicateMatchOrigin;
}

export type ImportItemStatus = "succeeded" | "duplicate" | "failed";

export interface ImportItemResult {
  fileName: string;
  fileSize: number;
  status: ImportItemStatus;
  reason?: string;
  duplicateOrigin?: DuplicateMatchOrigin;
}

export interface ImportBatchSummary {
  total: number;
  succeeded: number;
  duplicates: number;
  failed: number;
  duplicateFiles: ImportItemResult[];
  failedFiles: ImportItemResult[];
}

export interface DuplicateDetector {
  check: (candidate: AudioFileFingerprint) => DuplicateCheckResult;
  recordImported: (candidate: AudioFileFingerprint) => void;
}

export function normalizeAudioFileName(fileName: string): string {
  return fileName.trim().toLowerCase();
}

function isValidNonNegativeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function extractStoredMusicFingerprint(
  record: StoredMusicFingerprintSource
): AudioFileFingerprint | null {
  if (typeof record.fileName !== "string") return null;
  const normalizedName = normalizeAudioFileName(record.fileName);
  if (!normalizedName) return null;

  const fileSize = isValidNonNegativeNumber(record.fileSize)
    ? record.fileSize
    : isValidNonNegativeNumber(record.fileData?.byteLength)
      ? record.fileData.byteLength
      : null;

  if (fileSize === null) return null;
  if (!isValidNonNegativeNumber(record.duration)) return null;

  return {
    fileName: record.fileName.trim(),
    fileSize,
    duration: record.duration,
  };
}

export function isDuplicateFingerprint(
  candidate: AudioFileFingerprint,
  existing: AudioFileFingerprint,
  durationToleranceSeconds: number = DEFAULT_DURATION_TOLERANCE_SECONDS
): boolean {
  const candidateName = normalizeAudioFileName(candidate.fileName);
  const existingName = normalizeAudioFileName(existing.fileName);
  if (!candidateName || !existingName) return false;
  if (candidateName !== existingName) return false;

  if (
    !isValidNonNegativeNumber(candidate.fileSize) ||
    !isValidNonNegativeNumber(existing.fileSize)
  ) {
    return false;
  }
  if (candidate.fileSize !== existing.fileSize) return false;

  if (
    !isValidNonNegativeNumber(candidate.duration) ||
    !isValidNonNegativeNumber(existing.duration)
  ) {
    return false;
  }

  const tolerance = isValidNonNegativeNumber(durationToleranceSeconds)
    ? durationToleranceSeconds
    : DEFAULT_DURATION_TOLERANCE_SECONDS;

  return Math.abs(candidate.duration - existing.duration) <= tolerance;
}

function makeBucketKey(fileName: string, fileSize: number): string {
  return `${normalizeAudioFileName(fileName)}::${fileSize}`;
}

export function createDuplicateDetector(
  existingRecords: readonly StoredMusicFingerprintSource[],
  durationToleranceSeconds: number = DEFAULT_DURATION_TOLERANCE_SECONDS
): DuplicateDetector {
  const libraryBuckets = new Map<string, AudioFileFingerprint[]>();
  const batchBuckets = new Map<string, AudioFileFingerprint[]>();

  const addToBucket = (
    buckets: Map<string, AudioFileFingerprint[]>,
    fp: AudioFileFingerprint
  ): void => {
    const key = makeBucketKey(fp.fileName, fp.fileSize);
    const list = buckets.get(key);
    if (list) {
      list.push(fp);
    } else {
      buckets.set(key, [fp]);
    }
  };

  for (const record of existingRecords) {
    const fp = extractStoredMusicFingerprint(record);
    if (fp) {
      addToBucket(libraryBuckets, fp);
    }
  }

  return {
    check(candidate: AudioFileFingerprint): DuplicateCheckResult {
      if (
        !normalizeAudioFileName(candidate.fileName) ||
        !isValidNonNegativeNumber(candidate.fileSize) ||
        !isValidNonNegativeNumber(candidate.duration)
      ) {
        return { isDuplicate: false };
      }

      const key = makeBucketKey(candidate.fileName, candidate.fileSize);

      const libraryMatches = libraryBuckets.get(key);
      if (
        libraryMatches?.some((existing) =>
          isDuplicateFingerprint(candidate, existing, durationToleranceSeconds)
        )
      ) {
        return { isDuplicate: true, origin: "library" };
      }

      const batchMatches = batchBuckets.get(key);
      if (
        batchMatches?.some((existing) =>
          isDuplicateFingerprint(candidate, existing, durationToleranceSeconds)
        )
      ) {
        return { isDuplicate: true, origin: "batch" };
      }

      return { isDuplicate: false };
    },

    recordImported(candidate: AudioFileFingerprint): void {
      if (
        !normalizeAudioFileName(candidate.fileName) ||
        !isValidNonNegativeNumber(candidate.fileSize) ||
        !isValidNonNegativeNumber(candidate.duration)
      ) {
        return;
      }
      addToBucket(batchBuckets, {
        fileName: candidate.fileName.trim(),
        fileSize: candidate.fileSize,
        duration: candidate.duration,
      });
    },
  };
}

export function buildImportBatchSummary(items: readonly ImportItemResult[]): ImportBatchSummary {
  let succeeded = 0;
  const duplicateFiles: ImportItemResult[] = [];
  const failedFiles: ImportItemResult[] = [];

  for (const item of items) {
    if (item.status === "succeeded") {
      succeeded += 1;
    } else if (item.status === "duplicate") {
      duplicateFiles.push(item);
    } else {
      failedFiles.push(item);
    }
  }

  return {
    total: items.length,
    succeeded,
    duplicates: duplicateFiles.length,
    failed: failedFiles.length,
    duplicateFiles,
    failedFiles,
  };
}

export function formatImportSummaryLine(
  summary: Pick<ImportBatchSummary, "succeeded" | "duplicates" | "failed">
): string {
  const { succeeded, duplicates, failed } = summary;
  return [
    succeeded > 0 ? `导入了 ${succeeded} 首` : "没有导入新的歌",
    duplicates > 0 && `跳过 ${duplicates} 首重复的`,
    failed > 0 && `${failed} 首没导入成`,
  ]
    .filter(Boolean)
    .join("，");
}

export function formatDuplicateOriginReason(origin: DuplicateMatchOrigin | undefined): string {
  return origin === "batch" ? "这次选了两遍" : "曲库里已经有了";
}
