"use client";

import React, { useCallback, useMemo, useState } from "react";
import { ListMusic, Play, Trash2 } from "lucide-react";
import { useAudioStore } from "@/store/audioStore";
import { usePlaylistGroupStore, type PlaylistGroup } from "@/store/playlistGroupStore";

export const SavedMixPlaylistsSection: React.FC = () => {
  const groups = usePlaylistGroupStore((state) => state.groups);
  const deleteGroup = usePlaylistGroupStore((state) => state.deleteGroup);
  const playQueue = useAudioStore((state) => state.playQueue);
  const [feedback, setFeedback] = useState<string | null>(null);

  const customGroups = useMemo(() => groups.filter((group) => group.type === "custom"), [groups]);

  const handlePlayGroup = useCallback(
    (group: PlaylistGroup) => {
      if (group.songs.length === 0) return;
      playQueue(group.songs, 0);
      setFeedback(`正在播放「${group.name}」（${group.songs.length} 首）`);
    },
    [playQueue]
  );

  const handleDeleteGroup = useCallback(
    (group: PlaylistGroup) => {
      deleteGroup(group.id);
      setFeedback(`已删除混音歌单「${group.name}」`);
    },
    [deleteGroup]
  );

  return (
    <section
      data-testid="saved-mix-playlists"
      className="space-y-3 rounded-card border border-line bg-surface-content p-4"
    >
      <div className="flex items-center gap-2">
        <ListMusic className="h-4 w-4 text-fg-secondary" />
        <h3 className="text-body font-medium text-fg">已保存的混音歌单</h3>
      </div>

      {feedback && (
        <p role="status" aria-live="polite" className="text-caption text-fg-secondary">
          {feedback}
        </p>
      )}

      {customGroups.length === 0 ? (
        <p className="text-caption text-fg-tertiary">暂无已保存的智能混音歌单</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {customGroups.map((group) => (
            <article
              key={group.id}
              className="space-y-3 rounded-card border border-line bg-surface-base p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="truncate text-body font-medium text-fg">{group.name}</h4>
                  <p className="text-caption text-fg-tertiary">{group.songs.length} 首曲目</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handlePlayGroup(group)}
                    className="inline-flex items-center gap-1 rounded-control border border-line px-2.5 py-1 text-caption text-fg hover:bg-white/[0.06]"
                  >
                    <Play className="h-3 w-3" />
                    <span>播放</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteGroup(group)}
                    className="inline-flex items-center gap-1 rounded-control border border-line px-2.5 py-1 text-caption text-danger hover:bg-white/[0.06]"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>删除</span>
                  </button>
                </div>
              </div>
              {group.songs.length > 0 && (
                <div className="space-y-1 text-caption text-fg-tertiary">
                  {group.songs.slice(0, 3).map((song) => (
                    <div key={song.id} className="truncate">
                      {song.title} · {song.artist}
                    </div>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
