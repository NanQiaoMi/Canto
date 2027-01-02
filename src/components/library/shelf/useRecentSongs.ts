import { useMemo, useState } from "react";
import { useQueueStore } from "@/store/queueStore";
import type { Song } from "@/types/song";
import { useRecordedSongs } from "../history/useRecordedSongs";

/** 播放记录存下来就是这么多首，重新打开前后一样多 */
const RECENT_COUNT = 30;

/**
 * 真的放过的歌，最近的在前，和「听歌记录」用同一份记录；文件已经不在的不列。
 * 打开时是什么顺序就一直是什么顺序，不然从这里放一首，后面的全会挪位置。
 */
export function useRecentSongs(): Song[] {
  const history = useQueueStore((state) => state.history);
  const [shown, setShown] = useState(history);
  if (shown.length === 0 && history.length > 0) setShown(history);
  const find = useRecordedSongs();

  return useMemo(
    () =>
      shown.slice(0, RECENT_COUNT).flatMap(({ id }) => {
        const found = find(id);
        return found?.isPlayable ? [found.song] : [];
      }),
    [shown, find]
  );
}
