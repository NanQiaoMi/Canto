import { useEffect, useState } from "react";
import { PLAYLISTS_RESTORED, readSavedPlaylists } from "@/lib/library/savedPlaylists";

const readOrigins = (): ReadonlySet<string> =>
  new Set(
    readSavedPlaylists().flatMap(({ origin }) =>
      origin ? [`${origin.platform}:${origin.id}`] : []
    )
  );

/** 已经导入过哪些平台歌单，写成「平台:编号」；导入、删除后会自己更新 */
export function useSavedOrigins(): ReadonlySet<string> {
  const [origins, setOrigins] = useState(readOrigins);
  useEffect(() => {
    const reload = () => setOrigins(readOrigins());
    window.addEventListener(PLAYLISTS_RESTORED, reload);
    return () => window.removeEventListener(PLAYLISTS_RESTORED, reload);
  }, []);
  return origins;
}
