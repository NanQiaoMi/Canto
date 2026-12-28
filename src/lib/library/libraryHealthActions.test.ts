import { describe, expect, it } from "vitest";
import { getLibraryHealthStatus } from "./libraryHealthActions";

describe("libraryHealthActions", () => {
  it("classifies visible health states", () => {
    expect(getLibraryHealthStatus({ songsCount: 0, hasScanned: false, totalIssues: 0 })).toBe(
      "empty"
    );
    expect(getLibraryHealthStatus({ songsCount: 3, hasScanned: false, totalIssues: 0 })).toBe(
      "ready"
    );
    expect(getLibraryHealthStatus({ songsCount: 3, hasScanned: true, totalIssues: 0 })).toBe(
      "healthy"
    );
    expect(getLibraryHealthStatus({ songsCount: 3, hasScanned: true, totalIssues: 2 })).toBe(
      "issues"
    );
  });
});
