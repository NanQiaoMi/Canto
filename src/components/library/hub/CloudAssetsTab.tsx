"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { EmptyNote } from "@/components/paper/EmptyArt";
import { Word } from "@/components/paper/SideSheet";
import { Waiting } from "@/components/paper/Waiting";
import { useGradualCount } from "@/hooks/useGradualCount";
import { hasCover } from "@/hooks/useMissingCovers";
import { useOpenedPlaylist } from "@/hooks/useOpenedPlaylist";
import { useSavedOrigins } from "@/hooks/useSavedOrigins";
import { songKey } from "@/hooks/useSongPicking";
import {
  playlistKey,
  readPlaylistTracks,
  saveReadPlaylist,
  seenPlaylists,
} from "@/store/actions/playlistImportActions";
import { showToast } from "@/store/actions/uiActions";
import { useAudioStore } from "@/store/audioStore";
import { usePanelStore } from "@/store/panelStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { selectSongs } from "@/store/selectors/playlistSelectors";
import { useOfflineDownloadStore } from "@/store/useOfflineDownloadStore";
import {
  useUserAccountStore,
  type CloudPlaylist,
  type PlatformType,
  type UserProfile,
} from "@/store/userAccountStore";
import type { Song } from "@/types/song";
import { PlaylistCover } from "../playlists/PlaylistCover";
import styles from "./Online.module.css";
import { OnlinePlaylist } from "./OnlinePlaylist";
import { OnlineSongList } from "./OnlineSongList";
import { TextTabs } from "./TextTabs";

const PLATFORMS: readonly (readonly [PlatformType, string])[] = [
  ["netease", "网易云"],
  ["qq", "QQ 音乐"],
  ["kugou", "酷狗"],
  ["kuwo", "酷我"],
  ["qishui", "汽水音乐"],
];

const listsPlaylists = (platform: PlatformType) => platform === "netease" || platform === "qq";

type CardAction = "play" | "download" | "import";

interface CardsProps {
  playlists: CloudPlaylist[];
  saved: ReadonlySet<string>;
  /** 正在读的那张 */
  busy: string | null;
  onOpen: (button: HTMLElement, playlist: CloudPlaylist) => void;
  onDo: (action: CardAction, playlist: CloudPlaylist) => void;
}

function Cards({ playlists, saved, busy, onOpen, onDo }: CardsProps) {
  const count = useGradualCount(playlists.length);
  return (
    <ul className={styles.cards}>
      {playlists.slice(0, count).map((playlist) => {
        const key = playlistKey(playlist);
        const { name, coverImgUrl, trackCount } = playlist;
        const isBusy = busy === key;
        return (
          <li key={key}>
            <button
              type="button"
              className={styles.card}
              onClick={(event) => onOpen(event.currentTarget, playlist)}
            >
              <span data-playlist-cover className={styles.cardCover}>
                <PlaylistCover covers={hasCover(coverImgUrl) ? [coverImgUrl] : []} sizes="220px" />
              </span>
              <b title={name}>{name}</b>
              <span>
                {trackCount} 首{saved.has(key) && "，已导入"}
              </span>
            </button>
            <p className={styles.cardWords}>
              {isBusy ? (
                <span role="status">正在读</span>
              ) : (
                (
                  [
                    ["play", "播放"],
                    ["download", "下载"],
                    ["import", saved.has(key) ? "更新" : "导入"],
                  ] as const
                ).map(([action, label]) => (
                  <Word
                    key={action}
                    aria-label={`${label}「${name}」`}
                    disabled={busy !== null}
                    onClick={() => onDo(action, playlist)}
                  >
                    {label}
                  </Word>
                ))
              )}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

interface AccountSongsProps {
  playlists: CloudPlaylist[];
}

/** 账号歌单里的歌合在一起；只列读过的歌单，不偷偷把每一张都取一遍 */
function AccountSongs({ playlists }: AccountSongsProps) {
  const seen = seenPlaylists.use();
  const librarySongs = usePlaylistStore(selectSongs);
  const [query, setQuery] = useState("");
  const [range, setRange] = useState<"all" | "new">("all");
  const [reading, setReading] = useState<{ name: string; at: number } | null>(null);
  const [failed, setFailed] = useState(0);
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  const { songs, names, readCount } = useMemo(() => {
    const found = new Map<string, Song>();
    const inLists = new Map<string, string[]>();
    let read = 0;
    for (const playlist of playlists) {
      const tracks = seen.get(playlistKey(playlist));
      if (!tracks) continue;
      read += 1;
      for (const song of tracks) {
        const key = songKey(song);
        if (!found.has(key)) found.set(key, song);
        const lists = inLists.get(key) ?? [];
        if (!lists.includes(playlist.name)) lists.push(playlist.name);
        inLists.set(key, lists);
      }
    }
    return { songs: [...found.values()], names: inLists, readCount: read };
  }, [playlists, seen]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const owned = new Set(range === "new" ? librarySongs.map(({ id }) => String(id)) : []);
    return songs.filter(
      (song) =>
        !owned.has(String(song.id)) &&
        (!q ||
          [song.title, song.artist, song.album].some((text) => text?.toLowerCase().includes(q)))
    );
  }, [songs, librarySongs, query, range]);

  const noteOf = useCallback(
    (song: Song) => {
      const lists = names.get(songKey(song));
      if (!lists) return undefined;
      return lists.length > 1 ? `在「${lists[0]}」等 ${lists.length} 张里` : `在「${lists[0]}」里`;
    },
    [names]
  );

  const readRest = async () => {
    const rest = playlists.filter((playlist) => !seenPlaylists.get().has(playlistKey(playlist)));
    const controller = new AbortController();
    running.current = controller;
    let failures = 0;
    setFailed(0);
    for (const [index, playlist] of rest.entries()) {
      setReading({ name: playlist.name, at: readCount + index + 1 });
      try {
        await readPlaylistTracks(playlist, controller.signal);
      } catch {
        if (!controller.signal.aborted) failures += 1;
      }
      if (controller.signal.aborted) break;
    }
    setReading(null);
    setFailed(failures);
  };

  const left = playlists.length - readCount;
  return (
    <section aria-label="账号里的歌" className={styles.platform}>
      <div className={styles.platformHead}>
        <h3>账号里的歌</h3>
        <p role="status">
          {reading
            ? `正在读「${reading.name}」，第 ${reading.at} 张，共 ${playlists.length} 张`
            : readCount === 0
              ? `账号里有 ${playlists.length} 张歌单，读出来才能一起找歌`
              : `读了 ${readCount} 张歌单，共 ${playlists.length} 张，合起来 ${songs.length} 首`}
          {!reading && failed > 0 && `，有 ${failed} 张没读到`}
        </p>
        <div className={styles.platformWords}>
          {reading ? (
            <Word onClick={() => running.current?.abort()}>停下</Word>
          ) : (
            left > 0 && (
              <Word onClick={() => void readRest()}>
                {readCount === 0 ? "全部读出来" : `读其余 ${left} 张`}
              </Word>
            )
          )}
        </div>
      </div>
      {songs.length > 0 && (
        <OnlineSongList songs={visible} noteOf={noteOf}>
          <label className={styles.find}>
            <Search className="h-4 w-4 shrink-0" />
            <input
              type="text"
              aria-label="在账号的歌里找"
              placeholder="找歌名、歌手、专辑"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <TextTabs
            label="显示哪些"
            value={range}
            options={[
              ["all", "全部"],
              ["new", "曲库里还没有的"],
            ]}
            onChange={setRange}
          />
          {visible.length === 0 && (
            <EmptyNote art="lens" title="没有这样的歌" hint="换个词，或者看全部。">
              <Word
                onClick={() => {
                  setQuery("");
                  setRange("all");
                }}
              >
                看全部
              </Word>
            </EmptyNote>
          )}
        </OnlineSongList>
      )}
    </section>
  );
}

/** 云端：每个平台一行，登录了就把歌单摆出来 */
export const CloudAssetsTab: React.FC = () => {
  const neteaseUser = useUserAccountStore((state) => state.neteaseUser);
  const qqUser = useUserAccountStore((state) => state.qqUser);
  const kugouUser = useUserAccountStore((state) => state.kugouUser);
  const kuwoUser = useUserAccountStore((state) => state.kuwoUser);
  const qishuiUser = useUserAccountStore((state) => state.qishuiUser);
  const userPlaylists = useUserAccountStore((state) => state.userPlaylists);
  const isLoading = useUserAccountStore((state) => state.isLoadingPlaylists);
  const playlistsError = useUserAccountStore((state) => state.playlistsError);
  const fetchUserPlaylists = useUserAccountStore((state) => state.fetchUserPlaylists);
  const setActivePlatform = useUserAccountStore((state) => state.setActivePlatform);
  const openPanel = usePanelStore((state) => state.openPanel);
  const playQueue = useAudioStore((state) => state.playQueue);
  const addBatchDownloads = useOfflineDownloadStore((state) => state.addBatchDownloads);
  const saved = useSavedOrigins();

  const { opened, open, close, pageRef } = useOpenedPlaylist<CloudPlaylist>();
  const [busy, setBusy] = useState<string | null>(null);

  const users: Record<PlatformType, UserProfile> = {
    netease: neteaseUser,
    qq: qqUser,
    kugou: kugouUser,
    kuwo: kuwoUser,
    qishui: qishuiUser,
  };

  const openAccount = (platform: PlatformType) => {
    setActivePlatform(platform);
    openPanel("accountCenter");
  };

  const refresh = () => {
    // 平台上可能加了歌，读过的也重新读
    seenPlaylists.set(new Map());
    void fetchUserPlaylists();
  };

  const act = async (action: CardAction, playlist: CloudPlaylist) => {
    const { name } = playlist;
    setBusy(playlistKey(playlist));
    try {
      const songs = await readPlaylistTracks(playlist);
      if (songs.length === 0) throw new Error("里面没有能读到的歌");
      if (action === "play") playQueue(songs, 0);
      else if (action === "download") {
        addBatchDownloads(songs, "lossless");
        showToast(`开始下载「${name}」的 ${songs.length} 首，进度在「存储」里看`);
      } else {
        const result = saveReadPlaylist(playlist, songs, "account");
        showToast(`「${name}」导入了 ${result.saved} 首，在「歌单」里`, "success");
      }
    } catch (error) {
      const isPlain = error instanceof Error && /[一-龥]/.test(error.message);
      showToast(`「${name}」没读出来：${isPlain ? error.message : "网络不通"}`, "error");
    }
    setBusy(null);
  };

  const describe = (platform: PlatformType, count: number) => {
    const user = users[platform];
    if (platform === "qishui") return "现在还接不上。";
    if (user.loggedIn) {
      const who = [user.nickname, user.vipLabel].filter(Boolean).join("，") || "已登录";
      return listsPlaylists(platform) ? `${who}，${count} 张歌单` : who;
    }
    if (user.hasCookie) return `${user.vipLabel}。能用来搜歌和听歌，歌单还读不到。`;
    return listsPlaylists(platform)
      ? "登录后，自己建的和收藏的歌单会摆在这里。"
      : "登录后能搜歌和听歌，歌单还读不到。";
  };

  return (
    <div ref={pageRef}>
      {opened && (
        <OnlinePlaylist
          playlist={{ ...opened, creatorName: undefined }}
          via="account"
          onBack={close}
        />
      )}
      <div hidden={opened !== null}>
        {playlistsError && (
          <div role="alert" className={styles.say}>
            <p className="whitespace-pre-line">{playlistsError}</p>
            <Word onClick={refresh}>再取一次</Word>
          </div>
        )}
        {PLATFORMS.map(([platform, label]) => {
          const user = users[platform];
          const isIn = user.loggedIn;
          const playlists = isIn ? userPlaylists.filter(({ source }) => source === platform) : [];
          return (
            <section key={platform} aria-label={label} className={styles.platform}>
              <div className={styles.platformHead}>
                <h3>{label}</h3>
                <p>{describe(platform, playlists.length)}</p>
                <div className={styles.platformWords}>
                  {isIn && listsPlaylists(platform) && (
                    <Word disabled={isLoading} onClick={refresh}>
                      刷新
                    </Word>
                  )}
                  {platform !== "qishui" && (
                    <Word
                      aria-label={`${isIn || user.hasCookie ? "账号" : "登录"}，${label}`}
                      onClick={() => openAccount(platform)}
                    >
                      {isIn || user.hasCookie ? "账号" : "登录"}
                    </Word>
                  )}
                </div>
              </div>
              {isIn && isLoading && playlists.length === 0 && <Waiting>正在取歌单</Waiting>}
              {playlists.length > 0 && (
                <Cards
                  playlists={playlists}
                  saved={saved}
                  busy={busy}
                  onOpen={open}
                  onDo={(action, playlist) => void act(action, playlist)}
                />
              )}
            </section>
          );
        })}
        {userPlaylists.length > 0 && <AccountSongs playlists={userPlaylists} />}
      </div>
    </div>
  );
};
