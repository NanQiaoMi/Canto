import React from "react";

/** record 空唱片，broken 断了的线，lens 放大镜，rings 还没有年轮 */
export type EmptyArtKind = "record" | "broken" | "lens" | "rings";

/** 一根从外往里绕的线；画得大时 perLap 给多一点，免得看出折角 */
export function spiral(
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  laps: number,
  perLap = 40
): string {
  const steps = Math.round(laps * perLap);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const r = outer - ((outer - inner) * i) / steps;
    const angle = (i / perLap) * Math.PI * 2 - Math.PI / 2;
    const [x, y] = [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
    return `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`;
  }).join("");
}

/** 声音一样的线：起伏由大到小，最后变平 */
function wave(from: number, to: number, swing: (share: number) => number): string {
  const steps = Math.round((to - from) * 2);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const x = from + i / 2;
    const y = 60 + Math.sin((x - from) * 0.62) * swing(i / steps);
    return `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`;
  }).join("");
}

const ART: Record<EmptyArtKind, { width: number; paths: string[] }> = {
  // 只有沟槽，没有刻上东西，中间留着片心
  record: { width: 120, paths: [spiral(60, 60, 57, 21, 8), "M60 57a3 3 0 1 0 0.01 0"] },
  // 唱到一半断了，断口两边错开
  broken: {
    width: 240,
    paths: [
      wave(2, 104, (share) => 6 + 26 * Math.sin(share * Math.PI)) + "L112 44",
      "M126 78L134 60" + "L238 60",
    ],
  },
  lens: {
    width: 120,
    paths: [spiral(50, 50, 47, 34, 3), "M83.6 83.6L117 117", "M30 50A20 20 0 0 1 50 30"],
  },
  // 只有最外面一圈，还没画完
  rings: {
    width: 120,
    paths: ["M60 3A57 57 0 1 1 10.6 88.5", "M60 57a3 3 0 1 0 0.01 0"],
  },
};

/** 空页面上的刻线小图：和唱片同一根线，用当前文字的颜色 */
export function EmptyArt({ kind, className = "" }: { kind: EmptyArtKind; className?: string }) {
  const { width, paths } = ART[kind];
  return (
    <svg
      viewBox={`0 0 ${width} 120`}
      className={className || "mb-5 block h-24 w-auto shrink-0"}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinejoin="round"
      aria-hidden="true"
      data-empty-art={kind}
    >
      {paths.map((d) => (
        <path key={d} d={d} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

interface EmptyNoteProps {
  art: EmptyArtKind;
  title: React.ReactNode;
  /** 一句怎么办 */
  hint?: React.ReactNode;
  children?: React.ReactNode;
}

/** 空页面：一张小图、一句现状、一句怎么办 */
export function EmptyNote({ art, title, hint, children }: EmptyNoteProps) {
  return (
    <div data-state="empty" className="shrink-0 py-8 text-ink">
      <EmptyArt kind={art} />
      <p className="text-title font-black">{title}</p>
      {hint && <p className="mt-2 max-w-[30em] text-soft">{hint}</p>}
      {children && <div className="mt-5 flex flex-wrap gap-x-6 gap-y-3">{children}</div>}
    </div>
  );
}
