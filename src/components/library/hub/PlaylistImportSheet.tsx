"use client";

import React, { useEffect, useMemo, useState } from "react";
import { SideSheet, Word, sheetStyles } from "@/components/paper/SideSheet";
import { sameOrigin } from "@/lib/library/savedPlaylists";
import { PLAYLIST_PLATFORM_NAMES, type PlaylistPlatform } from "@/lib/playlists/platforms";
import {
  importAccountPlaylist,
  importSharedPlaylist,
  type ImportResult,
} from "@/store/actions/playlistImportActions";
import { usePanelStore } from "@/store/panelStore";
import { useUserAccountStore, type CloudPlaylist } from "@/store/userAccountStore";
import type { Playlist } from "@/types/song";

const keyOf = (playlist: CloudPlaylist) => `${playlist.source}:${playlist.id}`;

const describe = ({ title, saved, total }: ImportResult) =>
  saved < total
    ? `「${title}」导入了 ${saved} 首，平台写着 ${total} 首，其余已下架或读不到`
    : `「${title}」导入了 ${saved} 首`;

interface PlaylistImportSheetProps {
  isOpen: boolean;
  onClose: () => void;
  saved: Playlist[];
  onImported: (playlistId: string) => void;
}

export function PlaylistImportSheet({
  isOpen,
  onClose,
  saved,
  onImported,
}: PlaylistImportSheetProps) {
  const userPlaylists = useUserAccountStore((state) => state.userPlaylists);
  const isLoading = useUserAccountStore((state) => state.isLoadingPlaylists);
  const loadError = useUserAccountStore((state) => state.playlistsError);
  const isLoggedIn = useUserAccountStore(
    (state) => state.neteaseUser.loggedIn || state.qqUser.loggedIn
  );
  const fetchUserPlaylists = useUserAccountStore((state) => state.fetchUserPlaylists);
  const openPanel = usePanelStore((state) => state.openPanel);

  const [link, setLink] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState<{ text: string; failed: boolean }[]>([]);

  useEffect(() => {
    if (isOpen && isLoggedIn) void fetchUserPlaylists();
  }, [isOpen, isLoggedIn, fetchUserPlaylists]);

  const imported = useMemo(
    () =>
      new Set(
        userPlaylists
          .filter((playlist) =>
            saved.some((item) =>
              sameOrigin(item.origin, {
                platform: playlist.source,
                id: playlist.id,
                via: "account",
              })
            )
          )
          .map(keyOf)
      ),
    [userPlaylists, saved]
  );
  const fresh = userPlaylists.filter((playlist) => !imported.has(keyOf(playlist)));
  const chosen = userPlaylists.filter((playlist) => picked.has(keyOf(playlist)));

  const run = async (jobs: { name: string; start: () => Promise<ImportResult> }[]) => {
    setNotes([]);
    let failures = 0;
    for (const [index, job] of jobs.entries()) {
      setBusy(
        jobs.length > 1 ? `正在取「${job.name}」，${index + 1}/${jobs.length}` : "正在取歌单"
      );
      let note;
      try {
        const result = await job.start();
        onImported(result.playlistId);
        note = { text: describe(result), failed: false };
      } catch (error) {
        failures += 1;
        const reason = error instanceof Error ? error.message : "网络不通";
        note = { text: job.name ? `「${job.name}」没导入：${reason}` : reason, failed: true };
      }
      setNotes((current) => [...current, note]);
    }
    setBusy(null);
    return failures === 0;
  };

  const toggle = (key: string) =>
    setPicked((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  return (
    <SideSheet
      isOpen={isOpen}
      onClose={onClose}
      title="导入歌单"
      footer={
        <>
          <span role="status" className="flex-1 basis-40 text-soft">
            {busy ?? (chosen.length > 0 ? `选了 ${chosen.length} 张` : "导入后存在这台设备上")}
          </span>
          <button
            type="button"
            className={sheetStyles.solid}
            disabled={chosen.length === 0 || busy !== null}
            onClick={async () => {
              await run(
                chosen.map((item) => ({
                  name: item.name,
                  start: () => importAccountPlaylist(item),
                }))
              );
              setPicked(new Set());
            }}
          >
            导入选中的
          </button>
        </>
      }
    >
      <div className={`${sheetStyles.body} custom-scrollbar pb-6`}>
        <h3 className={sheetStyles.group}>粘贴分享链接</h3>
        <p className="text-soft">
          网易云、QQ 音乐、酷狗、酷我的公开歌单都行，不用登录。整段分享文字一起粘贴也认得出来。
        </p>
        <form
          className="mt-3 flex items-end gap-5"
          onSubmit={async (event) => {
            event.preventDefault();
            if (await run([{ name: "", start: () => importSharedPlaylist(link) }])) setLink("");
          }}
        >
          <input
            value={link}
            onChange={(event) => setLink(event.target.value)}
            aria-label="歌单分享链接"
            placeholder="https://"
            autoComplete="off"
            className={sheetStyles.field}
          />
          <Word type="submit" disabled={!link.trim() || busy !== null}>
            导入
          </Word>
        </form>

        {notes.length > 0 && (
          <ul className="mt-4" aria-label="导入结果">
            {notes.map(({ text, failed }) => (
              <li key={text} className={`py-1 ${failed ? "text-danger" : ""}`}>
                {text}
              </li>
            ))}
          </ul>
        )}

        <h3 className={sheetStyles.group}>账号里的歌单</h3>
        {loadError && (
          <p role="alert" className="whitespace-pre-line py-2 text-danger">
            {loadError}
          </p>
        )}
        {!isLoggedIn ? (
          <p className="py-2 text-soft">
            登录网易云或 QQ 音乐后，歌单会自动列在这里。
            <Word className="ml-2 text-ink" onClick={() => openPanel("accountCenter")}>
              去登录
            </Word>
          </p>
        ) : userPlaylists.length === 0 ? (
          <p className="py-2 text-soft">{isLoading ? "正在取歌单" : "账号里没有歌单"}</p>
        ) : (
          <>
            <div className={sheetStyles.sub}>
              <span>
                找到 {userPlaylists.length} 张，{fresh.length} 张还没导入
              </span>
              <Word
                disabled={fresh.length === 0}
                onClick={() => setPicked(new Set(fresh.map(keyOf)))}
              >
                全选没导入的
              </Word>
            </div>
            {userPlaylists.map((playlist) => {
              const key = keyOf(playlist);
              const platform = PLAYLIST_PLATFORM_NAMES[playlist.source as PlaylistPlatform];
              return (
                <label key={key} className={`${sheetStyles.row} cursor-pointer`}>
                  <input
                    type="checkbox"
                    checked={picked.has(key)}
                    onChange={() => toggle(key)}
                    className="h-5 w-5 shrink-0 accent-[rgb(var(--c-ink))]"
                  />
                  <img
                    src={playlist.coverImgUrl || "/default-cover.svg"}
                    alt=""
                    loading="lazy"
                    className="h-12 w-12 shrink-0 object-cover"
                  />
                  <span className={sheetStyles.text}>
                    <b className={sheetStyles.name}>{playlist.name}</b>
                    <span className={sheetStyles.note}>
                      {platform}，{playlist.trackCount} 首
                      {imported.has(key) ? "，已导入，再导一次会更新" : ""}
                    </span>
                  </span>
                </label>
              );
            })}
          </>
        )}
      </div>
    </SideSheet>
  );
}
