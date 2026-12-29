import React from "react";
import { awardNumber, awardPath, type AwardLook } from "@/lib/disc/award";

interface AwardDiscProps {
  award: AwardLook & { unlocked: boolean; progress: number };
  className?: string;
}

/** 一枚成就是一张小唱片：拿到了整张印上颜色，没拿到只有刻线，边上一圈是进度 */
export function AwardDisc({ award, className = "h-16 w-16" }: AwardDiscProps) {
  const { unlocked, progress, total } = award;
  const share = total > 0 ? Math.min(1, progress / total) : 0;
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      data-award={unlocked ? "won" : "open"}
      className={`block shrink-0 ${unlocked ? "text-field-on" : "text-soft"} ${className}`}
      fill="none"
      stroke="currentColor"
    >
      <circle
        cx={50}
        cy={50}
        r={48}
        strokeWidth={unlocked ? 2.4 : 1.4}
        className={unlocked ? "fill-field" : undefined}
      />
      <path d={awardPath(award)} strokeWidth={1.5} strokeLinejoin="round" />
      <circle cx={50} cy={50} r={22} className="fill-sheet" strokeWidth={1.4} />
      {!unlocked && share > 0 && (
        <circle
          cx={50}
          cy={50}
          r={47}
          pathLength={100}
          strokeDasharray={`${share * 100} 100`}
          strokeWidth={6}
          transform="rotate(-90 50 50)"
          className="stroke-spot"
        />
      )}
      {awardNumber(award) ? (
        <text
          x={50}
          y={51}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={19}
          fontWeight={800}
          stroke="none"
          className="fill-ink"
        >
          {awardNumber(award)}
        </text>
      ) : (
        <circle cx={50} cy={50} r={3} stroke="none" className="fill-ink" />
      )}
    </svg>
  );
}
