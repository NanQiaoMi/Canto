import type { PersistCandidate } from "@/lib/storage/quotaPolicy";

export interface RecommendationEnvelope {
  state?: {
    playHistory?: unknown[];
    recommendations?: unknown[];
    negativeFeedback?: unknown[];
    dismissedSongIds?: unknown[];
    lastGeneratedAt?: number;
    lastGeneratedDate?: string;
    onlineSupplementEnabled?: boolean;
  };
  version?: number;
}

function cloneRecommendationEnvelope(value: unknown): RecommendationEnvelope {
  return JSON.parse(JSON.stringify(value)) as RecommendationEnvelope;
}

export function buildRecommendationCandidates(value: unknown): PersistCandidate[] {
  const candidates: PersistCandidate[] = [
    { value: JSON.stringify(cloneRecommendationEnvelope(value)) },
  ];

  const withoutRecommendations = cloneRecommendationEnvelope(value);
  if (withoutRecommendations.state) withoutRecommendations.state.recommendations = [];
  candidates.push({
    value: JSON.stringify(withoutRecommendations),
    degradedTo: "history-trimmed",
  });

  const trimmed = cloneRecommendationEnvelope(value);
  if (trimmed.state) {
    trimmed.state.recommendations = [];
    trimmed.state.playHistory = Array.isArray(trimmed.state.playHistory)
      ? trimmed.state.playHistory.slice(-100)
      : [];
    trimmed.state.negativeFeedback = Array.isArray(trimmed.state.negativeFeedback)
      ? trimmed.state.negativeFeedback.slice(-50)
      : [];
    trimmed.state.dismissedSongIds = Array.isArray(trimmed.state.dismissedSongIds)
      ? trimmed.state.dismissedSongIds.slice(-50)
      : [];
  }
  candidates.push({ value: JSON.stringify(trimmed), degradedTo: "pruned" });

  const minimal = cloneRecommendationEnvelope(value);
  if (minimal.state) {
    minimal.state.recommendations = [];
    minimal.state.playHistory = [];
    minimal.state.negativeFeedback = [];
    minimal.state.dismissedSongIds = [];
  }
  candidates.push({ value: JSON.stringify(minimal), degradedTo: "index-only" });

  return candidates;
}
