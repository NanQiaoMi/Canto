"use client";

import { useState } from "react";
import { usePlaylistStore } from "@/store/playlistStore";

/**
 * 曲库读取失败时的提示条。
 *
 * 以前读取 IndexedDB 失败会静默换成示例歌曲，用户会误以为自己的曲库没了。
 * 现在保持列表为空，并在这里说明原因、给出重试。
 */
export function LibraryLoadErrorBanner() {
  const status = usePlaylistStore((state) => state.libraryLoadStatus);
  const error = usePlaylistStore((state) => state.libraryLoadError);
  const initializePlaylist = usePlaylistStore((state) => state.initializePlaylist);
  const [dismissedError, setDismissedError] = useState<string | null>(null);

  if (status !== "error" || dismissedError === error) return null;

  return (
    <div
      role="alert"
      data-testid="library-load-error"
      className="fixed left-1/2 top-4 z-50 flex w-[min(560px,calc(100vw-32px))] -translate-x-1/2 items-center gap-3 border-l-4 border-danger bg-sheet px-4 py-3 text-body text-ink shadow-float"
    >
      <div className="min-w-0 flex-1">
        <p className="font-medium">本地曲库读取失败</p>
        <p className="truncate text-soft" title={error ?? undefined}>
          这次没能读出已导入的歌曲，数据不会因此被删除。{error ? `原因：${error}` : ""}
        </p>
      </div>
      <button
        type="button"
        onClick={() => void initializePlaylist()}
        className="shrink-0 bg-ink px-3 py-1.5 font-bold text-paper"
      >
        重试
      </button>
      <button
        type="button"
        onClick={() => setDismissedError(error)}
        className="shrink-0 px-2 py-1.5 text-soft hover:text-ink"
        aria-label="关闭提示"
      >
        关闭
      </button>
    </div>
  );
}
