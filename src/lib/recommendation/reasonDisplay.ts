import type { RecommendationReason } from "@/utils/recommendationLogic";

const REASON_COPY: Record<RecommendationReason["code"], { label: string; detail: string }> = {
  "artist-match": {
    label: "常听的歌手",
    detail: "你最近常放这位歌手的歌。",
  },
  "genre-match": {
    label: "常听的风格",
    detail: "和你最近常听的曲风一样。",
  },
  "fresh-discovery": {
    label: "换换口味",
    detail: "有点新鲜，又不会离你的曲库太远。",
  },
  "replay-friendly": {
    label: "值得再听",
    detail: "你喜欢过它，或者反复听过它。",
  },
  "skip-avoidance": {
    label: "最近没跳过",
    detail: "近期没有切掉它的记录。",
  },
};

export interface RecommendationReasonDisplay {
  code: RecommendationReason["code"];
  label: string;
  detail: string;
  weightLabel: string;
}

export function buildRecommendationReasonDisplay(
  reasons: RecommendationReason[]
): RecommendationReasonDisplay[] {
  return reasons.map((reason) => {
    const copy = REASON_COPY[reason.code];

    return {
      code: reason.code,
      label: copy.label,
      detail: copy.detail,
      weightLabel: reason.weight > 0 ? `+${reason.weight}` : String(reason.weight),
    };
  });
}
