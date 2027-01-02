import { describe, expect, it } from "vitest";
import {
  buildImportBatchSummary,
  createDuplicateDetector,
  extractStoredMusicFingerprint,
  formatDuplicateOriginReason,
  formatImportSummaryLine,
  isDuplicateFingerprint,
  normalizeAudioFileName,
  type ImportItemResult,
} from "./importSummary";

describe("importSummary", () => {
  describe("normalizeAudioFileName", () => {
    it("trims whitespace and lowercases filenames", () => {
      expect(normalizeAudioFileName("  Artist - Song.MP3  ")).toBe("artist - song.mp3");
    });
  });

  describe("extractStoredMusicFingerprint", () => {
    it("prefers explicit fileSize when present", () => {
      expect(
        extractStoredMusicFingerprint({
          fileName: "track.mp3",
          fileSize: 4096,
          fileData: { byteLength: 2048 },
          duration: 215,
        })
      ).toEqual({
        fileName: "track.mp3",
        fileSize: 4096,
        duration: 215,
      });
    });

    it("falls back to fileData.byteLength for legacy records without fileSize", () => {
      expect(
        extractStoredMusicFingerprint({
          fileName: "legacy.flac",
          fileData: new ArrayBuffer(1024),
          duration: 180,
        })
      ).toEqual({
        fileName: "legacy.flac",
        fileSize: 1024,
        duration: 180,
      });
    });

    it("returns null when required fields are missing", () => {
      expect(
        extractStoredMusicFingerprint({ fileName: "", fileSize: 100, duration: 10 })
      ).toBeNull();
      expect(extractStoredMusicFingerprint({ fileName: "a.mp3", duration: 10 })).toBeNull();
      expect(extractStoredMusicFingerprint({ fileName: "a.mp3", fileSize: 100 })).toBeNull();
    });
  });

  describe("isDuplicateFingerprint", () => {
    const base = { fileName: "Jay - Sunny.mp3", fileSize: 512000, duration: 240 };

    it("matches identical filename, size, and duration (case-insensitive)", () => {
      expect(
        isDuplicateFingerprint(
          { fileName: "jay - sunny.mp3", fileSize: 512000, duration: 240 },
          base
        )
      ).toBe(true);
    });

    it("matches when duration is within ±1s tolerance", () => {
      expect(isDuplicateFingerprint({ ...base, duration: 241 }, base)).toBe(true);
      expect(isDuplicateFingerprint({ ...base, duration: 239.2 }, base)).toBe(true);
    });

    it("does not match when duration differs by more than 1s", () => {
      expect(isDuplicateFingerprint({ ...base, duration: 242 }, base)).toBe(false);
    });

    it("does not match when file size differs", () => {
      expect(isDuplicateFingerprint({ ...base, fileSize: 512001 }, base)).toBe(false);
    });

    it("does not match when filename differs", () => {
      expect(isDuplicateFingerprint({ ...base, fileName: "Other.mp3" }, base)).toBe(false);
    });
  });

  describe("createDuplicateDetector", () => {
    it("detects duplicates against existing library records and within the same batch", () => {
      const detector = createDuplicateDetector([
        {
          fileName: "existing.mp3",
          fileData: new ArrayBuffer(2048),
          duration: 200,
        },
      ]);

      // Matches existing library record (legacy record without fileSize)
      expect(detector.check({ fileName: "EXISTING.MP3", fileSize: 2048, duration: 200.5 })).toEqual(
        { isDuplicate: true, origin: "library" }
      );

      // Same filename but different size -> allowed
      expect(detector.check({ fileName: "existing.mp3", fileSize: 4096, duration: 200 })).toEqual({
        isDuplicate: false,
      });

      // Same filename and size but different duration -> allowed
      expect(detector.check({ fileName: "existing.mp3", fileSize: 2048, duration: 205 })).toEqual({
        isDuplicate: false,
      });

      // New file imported in current batch
      const firstBatchFile = { fileName: "new-song.mp3", fileSize: 1000, duration: 150 };
      expect(detector.check(firstBatchFile)).toEqual({ isDuplicate: false });
      detector.recordImported(firstBatchFile);

      // Duplicate of file imported earlier in the same batch
      expect(detector.check({ fileName: "new-song.mp3", fileSize: 1000, duration: 150.4 })).toEqual(
        { isDuplicate: true, origin: "batch" }
      );
    });
  });

  describe("buildImportBatchSummary & formatImportSummaryLine", () => {
    it("counts succeeded, duplicate, and failed items accurately", () => {
      const items: ImportItemResult[] = [
        ...Array.from({ length: 7 }, (_, i) => ({
          fileName: `track-${i + 1}.mp3`,
          fileSize: 1000 + i,
          status: "succeeded" as const,
        })),
        {
          fileName: "dup-library.mp3",
          fileSize: 2048,
          status: "duplicate",
          reason: formatDuplicateOriginReason("library"),
          duplicateOrigin: "library",
        },
        {
          fileName: "dup-batch.mp3",
          fileSize: 1000,
          status: "duplicate",
          reason: formatDuplicateOriginReason("batch"),
          duplicateOrigin: "batch",
        },
        {
          fileName: "corrupted.mp3",
          fileSize: 512,
          status: "failed",
          reason: "音频文件损坏或格式不受支持",
        },
      ];

      const summary = buildImportBatchSummary(items);
      expect(summary.total).toBe(10);
      expect(summary.succeeded).toBe(7);
      expect(summary.duplicates).toBe(2);
      expect(summary.failed).toBe(1);
      expect(summary.duplicateFiles).toHaveLength(2);
      expect(summary.failedFiles).toHaveLength(1);
      expect(formatImportSummaryLine(summary)).toBe("导入了 7 首，跳过 2 首重复的，1 首没导入成");
    });
  });
});
