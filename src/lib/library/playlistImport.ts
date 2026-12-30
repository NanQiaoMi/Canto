import type { Song } from "@/types/song";

/** 读得懂的歌单文件 */
export const PLAYLIST_FILES = ["m3u", "m3u8", "pls", "xspf", "wpl", "txt"] as const;
export type PlaylistFileFormat = (typeof PLAYLIST_FILES)[number];

/** 歌单文件里的一条。label 是没拆开的「歌手 - 歌名」 */
export interface PlaylistEntry {
  label?: string;
  title?: string;
  artist?: string;
  path?: string;
}

export interface PlaylistMatch {
  songs: Song[];
  /** 曲库里没找到的，写出来给人看 */
  missed: string[];
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeXml(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (whole, name: string) => {
    if (!name.startsWith("#")) return ENTITIES[name.toLowerCase()];
    const isHex = /^#x/i.test(name);
    const code = Number.parseInt(name.slice(isHex ? 2 : 1), isHex ? 16 : 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

const inTag = (xml: string, tag: string) => {
  const text = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i"))?.[1];
  return text === undefined ? undefined : decodeXml(text.trim());
};
const inAttribute = (xml: string, name: string) => {
  const found = xml.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"));
  return found ? decodeXml(found[1] ?? found[2]) : undefined;
};

/** 先看内容，再看文件名：有人把 .m3u 改成 .txt 发出来 */
export function playlistFormatOf(name: string, text: string): PlaylistFileFormat | null {
  const head = text
    .replace(/^\uFEFF/, "")
    .trimStart()
    .slice(0, 2000);
  if (/^#EXTM3U/i.test(head)) return "m3u8";
  if (/^\[playlist\]/i.test(head)) return "pls";
  if (/<playlist[\s>]/i.test(head)) return "xspf";
  if (/<smil[\s>]/i.test(head)) return "wpl";
  const extension = name.split(".").pop()?.toLowerCase();
  return PLAYLIST_FILES.find((format) => format === extension) ?? null;
}

export function parsePlaylistFile(text: string, format: PlaylistFileFormat): PlaylistEntry[] {
  const content = text.replace(/^\uFEFF/, "");
  if (format === "xspf") {
    return (content.match(/<track[\s>][\s\S]*?<\/track>/gi) ?? []).map((track) => ({
      title: inTag(track, "title"),
      artist: inTag(track, "creator"),
      path: inTag(track, "location"),
    }));
  }
  if (format === "wpl") {
    return (content.match(/<media\s[^>]*>/gi) ?? []).map((media) => ({
      title: inAttribute(media, "title") ?? inAttribute(media, "trackTitle"),
      artist: inAttribute(media, "artist") ?? inAttribute(media, "trackArtist"),
      path: inAttribute(media, "src"),
    }));
  }

  const lines = content.split(/\r\n|\r|\n/).map((line) => line.trim());
  if (format === "pls") {
    const byNumber = new Map<number, PlaylistEntry>();
    for (const line of lines) {
      const [, key, number, value] = line.match(/^(File|Title)(\d+)\s*=\s*(.+)$/i) ?? [];
      if (!value) continue;
      const entry = byNumber.get(Number(number)) ?? {};
      if (key.toLowerCase() === "file") entry.path = value;
      else entry.label = value;
      byNumber.set(Number(number), entry);
    }
    return [...byNumber].sort(([a], [b]) => a - b).map(([, entry]) => entry);
  }

  const entries: PlaylistEntry[] = [];
  let label: string | undefined;
  for (const line of lines) {
    if (!line) continue;
    if (line.startsWith("#")) {
      // 两条说明挨着：前一条没跟文件，也算一首
      const next = line.match(/^#EXTINF:[^,]*,(.*)$/i)?.[1].trim();
      if (!next) continue;
      if (label) entries.push({ label });
      label = next;
    } else if (format === "txt") {
      entries.push({ label: line, path: line });
    } else {
      entries.push({ label, path: line });
      label = undefined;
    }
  }
  if (label) entries.push({ label });
  return entries;
}

const plain = (text?: string) => (text ?? "").normalize("NFKC").toLowerCase().replace(/\s+/g, "");
const singers = (text?: string) =>
  (text ?? "")
    .split(/[;；、,，/&]|\s(?:feat|ft)\.?\s/i)
    .map(plain)
    .filter(Boolean);

function plainPath(path?: string): string {
  let text = (path ?? "").trim().replace(/^file:\/+/i, "");
  try {
    text = decodeURIComponent(text);
  } catch {
    // 文件名里本来就有 %
  }
  return plain(text).replace(/\\/g, "/");
}
/** 文件名去掉文件夹、后缀和前面的曲目号 */
const stemOf = (path?: string) => {
  let text = path ?? "";
  try {
    text = decodeURIComponent(text);
  } catch {
    // 同上
  }
  return (text.split(/[\\/]/).pop() ?? "").replace(/\.[a-z0-9]{2,5}$/i, "").trim();
};

/** 「歌手 - 歌名」和「歌名 - 歌手」都有人写，歌名里也可能有「-」，每种拆法都试 */
function splits(label: string): { title: string; artist?: string }[] {
  const parts = label.split(/\s+[-–—]\s+/);
  const ways: { title: string; artist?: string }[] = [];
  for (let at = 1; at < parts.length; at += 1) {
    const [left, right] = [parts.slice(0, at).join(" - "), parts.slice(at).join(" - ")];
    ways.push({ title: right, artist: left }, { title: left, artist: right });
  }
  return ways.length > 0 ? ways : [{ title: label }];
}

/**
 * 在曲库里认出歌单里的每一首。先看文件对不对得上，再看歌名和歌手都一样的。
 * 只有歌名、又正好只有一首叫这个名字，也算；拿不准就不算，不拿同一位歌手的别的歌凑数。
 */
export function matchPlaylist(entries: PlaylistEntry[], library: Song[]): PlaylistMatch {
  const byPath = new Map<string, Song>();
  const byStem = new Map<string, Song>();
  const byTitle = new Map<string, Song[]>();
  for (const song of library) {
    for (const path of [song.filePath, song.audioUrl, song.id, `${song.id}.mp3`]) {
      if (path && !byPath.has(plainPath(path))) byPath.set(plainPath(path), song);
    }
    const stem = plain(stemOf(song.filePath));
    if (stem && !byStem.has(stem)) byStem.set(stem, song);
    const title = plain(song.title);
    if (title) byTitle.set(title, [...(byTitle.get(title) ?? []), song]);
  }

  const byName = ({ title, artist }: { title: string; artist?: string }): Song | undefined => {
    const named = byTitle.get(plain(title)) ?? [];
    const wanted = singers(artist);
    if (wanted.length === 0) return named.length === 1 ? named[0] : undefined;
    return named.find((song) => singers(song.artist).some((name) => wanted.includes(name)));
  };
  const byLabel = (label: string): Song | undefined => {
    for (const way of splits(label)) {
      const song = byName(way);
      if (song) return song;
    }
    // 歌名里自己带着「-」
    return byName({ title: label });
  };

  const songs = new Map<string, Song>();
  const missed: string[] = [];
  for (const { label, title, artist, path } of entries) {
    const stem = stemOf(path);
    const song =
      byPath.get(plainPath(path)) ??
      (title && artist ? byName({ title, artist }) : undefined) ??
      (title && !artist ? byLabel(title) : undefined) ??
      (label ? byLabel(label) : undefined) ??
      (stem
        ? (byStem.get(plain(stem)) ??
          byLabel(stem) ??
          byLabel(stem.replace(/^\d{1,3}[\s.\-_]+/, "")))
        : undefined);
    if (song) songs.set(song.id, song);
    else {
      const name = label || [artist, title].filter(Boolean).join(" - ") || stem;
      if (name) missed.push(name);
    }
  }
  return { songs: [...songs.values()], missed };
}
