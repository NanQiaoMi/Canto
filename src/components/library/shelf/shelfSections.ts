import { isKnownName } from "@/lib/stats/listeningHistory";
import { PLAYLIST_PLATFORM_NAMES } from "@/lib/playlists/platforms";
import { readSavedPlaylists } from "@/lib/library/savedPlaylists";
import type { Playlist, Song } from "@/types/song";
import {
  BROWSE_OPTIONS,
  buildPlaylistItems,
  buildTrackItems,
  getBrowseSongs,
  pickShelfCovers,
  type ShelfBrowseType,
  type ShelfItem,
  type ShelfSources,
} from "../shelf3dItems";

/** 架子上的一张：多了歌曲数和放在哪一段 */
export interface ShelfRecordItem extends ShelfItem {
  count: number;
  from: string;
}

export interface ShelfSection {
  name: string;
  items: ShelfRecordItem[];
}

/** 一段唱片在某一层上的部分；一层放不下就接到下一层 */
export interface ShelfPiece extends ShelfSection {
  key: string;
  /** 这一部分从第几张开始（0 起），以及整段一共几张 */
  start: number;
  total: number;
  width: number;
  /** 封面朝外摆的几张 */
  faces?: ReadonlySet<string>;
}

const OWN = "我自己的";
const DAILY = "每天换";
const ARTISTS = "按歌手";
/** 有这么多首才单独成一张 */
const ARTIST_FROM = 2;
/** 书脊之间的缝、最后一张斜靠时多占的地方、两段之间的空 */
const GAP = 3;
const LEAN_SPACE = 22;
export const SECTION_SPACE = 30;
/** 少于这么多张就都站直 */
const LEAN_FROM = 5;

const platformName = (source: string) =>
  (PLAYLIST_PLATFORM_NAMES as Record<string, string>)[source] ??
  (source === "qishui" ? "汽水音乐" : source);

/** 刻这一张用的封面和名字；提前刻和真正显示的要一模一样，才用得上刻好的 */
export const discSongOf = ({ id, covers, title, songs }: ShelfRecordItem) => ({
  id: `shelf-${id}`,
  cover: covers[0],
  title,
  artist: songs[0]?.artist,
});

/** 自建歌单；「全部曲库」入口不算，它在架子上是「全部歌曲」 */
export const readShelfPlaylists = (): Playlist[] =>
  readSavedPlaylists().filter(
    (item) => item?.id && item.id !== "default-favorites" && Array.isArray(item.songs)
  );

/** 合唱的歌每位都算。逗号和 & 不拆：有的名字里本来就有 */
export const singersOf = (artist: string) =>
  artist
    .split(/[/;、|]|\s(?:feat|ft)\b\.?/i)
    .map((name) => name.trim())
    .filter(isKnownName);

/** 曲库里每位歌手一张，歌多的在前 */
function buildArtistRecords(songs: Song[]): ShelfRecordItem[] {
  const singers = new Map<string, { name: string; songs: Map<string, Song> }>();
  for (const song of songs) {
    for (const name of singersOf(song.artist ?? "")) {
      const key = name.toLowerCase();
      const singer = singers.get(key) ?? { name, songs: new Map() };
      singer.songs.set(String(song.id), song);
      singers.set(key, singer);
    }
  }
  return [...singers]
    .filter(([, singer]) => singer.songs.size >= ARTIST_FROM)
    .sort(([, a], [, b]) => b.songs.size - a.songs.size)
    .map(([key, { name, songs: own }]) => ({
      id: `artist-${key}`,
      type: "playlist",
      title: name,
      subtitle: `${own.size} 首歌`,
      covers: pickShelfCovers([...own.values()]),
      songs: [...own.values()],
      count: own.size,
      from: ARTISTS,
    }));
}

/**
 * 分好段的唱片。外层每一组从新的一层开始：自己的一组，各平台的一组，按歌手的一组。
 * 已经导入过的平台歌单只出现一次，用存在本地的那份。
 */
export function buildShelfGroups(
  browseType: ShelfBrowseType,
  sources: Omit<ShelfSources, "customPlaylists"> & { customPlaylists: Playlist[] }
): ShelfSection[][] {
  if (browseType !== "playlists") {
    const name = BROWSE_OPTIONS.find(({ type }) => type === browseType)?.name ?? "";
    const items = buildTrackItems(getBrowseSongs(browseType, sources)).map((item) => ({
      ...item,
      count: 1,
      from: name,
    }));
    return items.length > 0 ? [[{ name, items }]] : [];
  }

  const origins = new Map(sources.customPlaylists.map(({ id, origin }) => [id, origin]));
  const imported = new Set(
    sources.customPlaylists.flatMap(({ origin }) =>
      origin ? [`${origin.platform}:${origin.id}`] : []
    )
  );
  const cloudPlaylists = sources.cloudPlaylists.filter(
    ({ source, id }) => !imported.has(`${source}:${id}`)
  );
  const counts = new Map(cloudPlaylists.map(({ id, trackCount }) => [String(id), trackCount ?? 0]));

  const sections = new Map<string, ShelfRecordItem[]>([
    [OWN, []],
    [DAILY, []],
  ]);
  for (const item of buildPlaylistItems({ ...sources, cloudPlaylists })) {
    const source = item.cloudSource ?? origins.get(item.id)?.platform;
    const from = source ? platformName(source) : item.id === "pl-group-daily" ? DAILY : OWN;
    const count = item.cloudId ? (counts.get(item.cloudId) ?? 0) : item.songs.length;
    sections.set(from, [...(sections.get(from) ?? []), { ...item, count, from }]);
  }
  const filled = [...sections].flatMap(([name, items]) => (items.length ? [{ name, items }] : []));
  const isOwn = ({ name }: ShelfSection) => name === OWN || name === DAILY;
  const artists = buildArtistRecords(sources.songs);
  return [
    filled.filter(isOwn),
    filled.filter((section) => !isOwn(section)),
    artists.length > 0 ? [{ name: ARTISTS, items: artists }] : [],
  ].filter((group) => group.length > 0);
}

export const filterSections = (groups: ShelfSection[][], query: string): ShelfSection[][] =>
  groups
    .map((group) =>
      group
        .map((section) => ({
          ...section,
          items: section.items.filter((item) => matchesRecord(item, query)),
        }))
        .filter(({ items }) => items.length > 0)
    )
    .filter((group) => group.length > 0);

/** 歌单名、来源，或里面任何一首歌对得上 */
export function matchesRecord(item: ShelfRecordItem, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const has = (text?: string) => Boolean(text?.toLowerCase().includes(q));
  return (
    has(item.title) ||
    has(item.from) ||
    item.songs.some((song) => has(song.title) || has(song.artist) || has(song.album))
  );
}

/** 书脊厚度：歌越多越厚；单曲一样厚 */
export const spineWidth = (item: ShelfRecordItem): number =>
  item.song ? 34 : Math.round(Math.min(64, Math.max(30, 24 + Math.sqrt(item.count) * 2.4)));

export const isLeaning = (piece: ShelfPiece, index: number): boolean =>
  index === piece.items.length - 1 &&
  piece.start + piece.items.length === piece.total &&
  piece.items.length >= LEAN_FROM &&
  !piece.faces?.has(piece.items[index].id);

/** 把各段排进一层层架子，一层最宽 capacity；传 Infinity 就每组一层 */
export function packShelves(groups: ShelfSection[][], capacity: number): ShelfPiece[][] {
  return groups.flatMap((group) => {
    const rows: ShelfPiece[][] = [[]];
    let used = 0;
    for (const { name, items } of group) {
      let piece: ShelfPiece | null = null;
      items.forEach((item, index) => {
        const width = spineWidth(item) + GAP;
        const reserve = SECTION_SPACE + LEAN_SPACE;
        if (used > 0 && used + width + (piece ? 0 : reserve) > capacity) {
          rows.push([]);
          used = 0;
          piece = null;
        }
        if (!piece) {
          piece = {
            key: `${name}-${index}`,
            name,
            items: [],
            start: index,
            total: items.length,
            width: reserve,
          };
          rows[rows.length - 1].push(piece);
          used += reserve;
        }
        piece.items.push(item);
        piece.width += width;
        used += width;
      });
    }
    return rows;
  });
}

/** 一层最多几张封面朝外：三张以内全部朝外；多了从末尾挑，至少留六条书脊，画才看得出来 */
const facesAllowed = (count: number) =>
  count <= 3 ? count : Math.min(3, Math.max(count > 4 ? 2 : 1, count - 6));

/** 这一层还有空，就把末尾几张转过来封面朝外，像唱片店；faceWidth 是朝外时占的宽 */
export function turnFacesOut(row: ShelfPiece[], capacity: number, faceWidth: number): ShelfPiece[] {
  const items = row.flatMap((piece) => piece.items);
  let spare = capacity - row.reduce((sum, { width }) => sum + width, 0);
  const faces = new Set<string>();
  const allowed = facesAllowed(items.length);
  for (const item of [...items].reverse()) {
    const more = faceWidth - spineWidth(item);
    if (faces.size >= allowed || spare < more) break;
    faces.add(item.id);
    spare -= more;
  }
  if (faces.size === 0) return row;
  return row.map((piece) => ({
    ...piece,
    faces,
    width: piece.items.reduce(
      (sum, item) => (faces.has(item.id) ? sum + faceWidth - spineWidth(item) : sum),
      piece.width
    ),
  }));
}

/** 每条书脊露出画的哪一段：一条接一条，段与段之间的空和朝外摆的不算 */
export function spineOffsets(pieces: Pick<ShelfPiece, "items" | "faces">[]) {
  const at = new Map<string, number>();
  let width = 0;
  for (const { items, faces } of pieces) {
    for (const item of items) {
      if (faces?.has(item.id)) continue;
      at.set(item.id, width);
      width += spineWidth(item) + GAP;
    }
  }
  return { at, width: Math.max(0, width - GAP) };
}

export type SpineLook = "field" | "spot" | "ink" | "sheet";
const LOOKS: SpineLook[] = ["field", "field", "spot", "ink", "sheet"];

const hashOf = (text: string) =>
  Array.from(text).reduce((hash, char) => (hash * 31 + char.codePointAt(0)!) >>> 0, 7);

/** 书脊的样子只看名字，所以同一张永远长一个样 */
export const spineLook = (title: string): SpineLook => LOOKS[hashOf(title) % LOOKS.length];
/** 没有封面时颜色也从名字来 */
export const hueOf = (title: string): number => (hashOf(title) * 137) % 360;
