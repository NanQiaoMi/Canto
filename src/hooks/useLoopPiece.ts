import { useMemo } from "react";
import { useABLoopStore } from "@/store/abLoopStore";

/** 这首歌正在循环的那一段；没有在循环就是 null */
export function useLoopPiece(songId: string | undefined): { a: number; b: number } | null {
  const isMine = useABLoopStore(
    (state) => state.isEnabled && (state.songId === null || state.songId === songId)
  );
  const a = useABLoopStore((state) => state.pointA);
  const b = useABLoopStore((state) => state.pointB);
  return useMemo(() => (isMine && a !== null && b !== null ? { a, b } : null), [isMine, a, b]);
}
