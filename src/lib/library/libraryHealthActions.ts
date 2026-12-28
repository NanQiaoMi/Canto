export type LibraryHealthStatus = "empty" | "ready" | "healthy" | "issues";

export interface LibraryHealthStatusInput {
  songsCount: number;
  hasScanned: boolean;
  totalIssues: number;
}

export function getLibraryHealthStatus({
  songsCount,
  hasScanned,
  totalIssues,
}: LibraryHealthStatusInput): LibraryHealthStatus {
  if (songsCount === 0) return "empty";
  if (!hasScanned) return "ready";
  if (totalIssues === 0) return "healthy";
  return "issues";
}
