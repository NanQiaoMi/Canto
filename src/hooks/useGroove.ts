import { useEffect, useState } from "react";
import { listenForDisc, peekGroove, type GrooveResult } from "@/services/discEngraver";

/** 和大唱片一样，先让起播站稳再去听 */
const LISTEN_AFTER_MS = 1200;

/** 这首歌拉直的线；还在听是 null，画不出来时是原因。只听本机有的，不为它联网。 */
export function useGroove(songId: string): GrooveResult | null {
  const [heard, setHeard] = useState<{ songId: string; result: GrooveResult | null }>();
  useEffect(() => {
    if (peekGroove(songId)) return;
    let isAlive = true;
    const timer = setTimeout(async () => {
      await listenForDisc(songId).catch(() => false);
      if (isAlive) setHeard({ songId, result: peekGroove(songId) ?? "unreadable" });
    }, LISTEN_AFTER_MS);
    return () => {
      isAlive = false;
      clearTimeout(timer);
    };
  }, [songId]);
  return peekGroove(songId) ?? (heard?.songId === songId ? heard.result : null);
}
