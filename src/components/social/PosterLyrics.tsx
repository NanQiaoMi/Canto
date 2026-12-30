import React, { useMemo, useState } from "react";
import { Word, sheetStyles } from "@/components/paper/SideSheet";
import { isCreditLine } from "@/lib/lyrics/creditLines";

interface PosterLyricsProps {
  lines: string[];
  picked: string[];
  max: number;
  onToggle: (line: string) => void;
}

/** 选哪几句上海报；作词作曲收在最后，要印再点开 */
export function PosterLyrics({ lines, picked, max, onToggle }: PosterLyricsProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [words, credits] = useMemo(
    () => [lines.filter((line) => !isCreditLine(line)), lines.filter(isCreditLine)],
    [lines]
  );
  // 已经选了的不能藏着
  const showsCredits = isOpen || credits.some((line) => picked.includes(line));

  const row = (line: string) => {
    const isPicked = picked.includes(line);
    return (
      <button
        key={line}
        type="button"
        role="checkbox"
        aria-checked={isPicked}
        disabled={!isPicked && picked.length >= max}
        onClick={() => onToggle(line)}
        className="flex min-h-11 w-full items-center gap-3 border-t border-line py-2 text-left disabled:opacity-45"
      >
        <span aria-hidden="true" className={sheetStyles.tick}>
          {isPicked ? "✓" : ""}
        </span>
        <span className="min-w-0 break-words">{line}</span>
      </button>
    );
  };

  return (
    <div className="custom-scrollbar mt-3 max-h-[300px] overflow-y-auto pr-1">
      {words.map(row)}
      {credits.length > 0 && (
        <div className="border-t border-line py-3">
          <Word aria-expanded={showsCredits} onClick={() => setIsOpen(!showsCredits)}>
            作词作曲 {credits.length} 行
          </Word>
        </div>
      )}
      {showsCredits && credits.map(row)}
    </div>
  );
}
