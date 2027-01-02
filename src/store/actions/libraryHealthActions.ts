/** 缺东西的歌：标「不用管」，和曲库有变化时自动看一遍 */
import { generateHealthReport } from "@/lib/library/healthReport";
import { useLibraryHealthStore } from "@/store/libraryHealthStore";
import { usePlaylistStore } from "@/store/playlistStore";
import { useToastStore } from "@/store/toastStore";
import type { HealthIssueType } from "@/types/song";
import { openStorage } from "./storageActions";
import { showUndo } from "./undoActions";

const setIgnored = (change: (ids: string[]) => string[]): void => {
  useLibraryHealthStore.setState((state) => ({ ignoredIssueIds: change(state.ignoredIssueIds) }));
};

const forget = (ids: readonly string[]): void => {
  const gone = new Set(ids);
  setIgnored((now) => now.filter((id) => !gone.has(id)));
};

/** 标成不用管。原来就标过的，撤销时不动 */
export function ignoreIssues(ids: readonly string[], message?: string): void {
  const known = new Set(useLibraryHealthStore.getState().ignoredIssueIds);
  const fresh = ids.filter((id) => !known.has(id));
  setIgnored((now) => [...now, ...fresh]);
  if (message) showUndo(message, () => forget(fresh));
}

export const listAgain = forget;

/** 自动看的时候只提这几样；没有歌词太常见，每次都说会烦 */
const WORTH_SAYING: readonly (readonly [HealthIssueType, string])[] = [
  ["duplicate", "重复"],
  ["missing_file", "找不到文件"],
  ["low_quality", "时长不对"],
  ["missing_metadata", "缺歌名或歌手"],
  ["missing_cover", "没有封面"],
];
/** 导入、改名常常一连好几下，都停了再看 */
const SETTLE_MS = 3000;

/** 曲库有变化就在空闲时看一遍，只在有新问题时说一声。返回停下的办法 */
export function watchLibrary(): () => void {
  /** 这次打开里见过的问题；null 是曲库还没读好 */
  let seen: Set<string> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const look = () => {
    const { songs, libraryLoadStatus } = usePlaylistStore.getState();
    if (libraryLoadStatus !== "ready" && libraryLoadStatus !== "error") return;
    const { autoScan, ignoredIssueIds } = useLibraryHealthStore.getState();
    // 关着的时候不看；再打开时从那一刻的样子算起
    if (!autoScan) {
      seen = null;
      return;
    }
    const { issues } = generateHealthReport(songs, ignoredIssueIds);
    const known = seen;
    seen = new Set([...(known ?? []), ...issues.map(({ id }) => id)]);
    if (!known) return;
    const fresh = issues.filter(({ id }) => !known.has(id));
    const parts = WORTH_SAYING.flatMap(([type, name]) => {
      const count = fresh.filter((issue) => issue.type === type).length;
      return count > 0 ? { type, text: `${count} 首${name}` } : [];
    });
    if (parts.length === 0) return;
    const place = parts[0].type === "duplicate" ? "tidy" : "gaps";
    useToastStore
      .getState()
      .showToast(`曲库里新发现 ${parts.map(({ text }) => text).join("、")}`, "info", 8000, {
        action: { label: "去整理", run: () => openStorage(place) },
      });
  };

  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(
      () => ("requestIdleCallback" in window ? requestIdleCallback(look) : look()),
      SETTLE_MS
    );
  };
  const stops = [
    usePlaylistStore.subscribe((now, before) => {
      if (now.songs !== before.songs || now.libraryLoadStatus !== before.libraryLoadStatus) later();
    }),
    useLibraryHealthStore.subscribe((now, before) => {
      if (now.autoScan !== before.autoScan) later();
    }),
  ];
  later();
  return () => {
    clearTimeout(timer);
    stops.forEach((stop) => stop());
  };
}
