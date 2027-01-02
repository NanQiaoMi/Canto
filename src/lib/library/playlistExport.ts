import type { Song } from "@/types/song";

export type PlaylistFormat = "m3u8" | "csv";

/** M3U 一行一条，文字里的换行会把条目拆断 */
const oneLine = (text?: string) => (text ?? "").replace(/[\r\n]+/g, " ");

// 以 = + - @ 开头的格子会被 Excel 当公式执行，前面加单引号只当文字
const cell = (text: string) =>
  `"${(/^\s*[=+\-@]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;

export function toM3U(songs: Song[]): string {
  const entries = songs.map(
    (song) =>
      `#EXTINF:${Math.round(song.duration || 0)},${oneLine(song.artist)} - ${oneLine(song.title)}\n` +
      `${oneLine(song.audioUrl)}\n`
  );
  return `#EXTM3U\n${entries.join("")}`;
}

export function toCSV(songs: Song[]): string {
  const rows = songs.map((song, index) =>
    [
      index + 1,
      cell(song.title || ""),
      cell(song.artist || ""),
      cell(song.album || ""),
      Math.round(song.duration || 0),
      cell(song.source || "online"),
    ].join(",")
  );
  // 开头的 BOM 让 Excel 按 UTF-8 打开，中文才不乱码
  return `\uFEFF${["序号,歌曲名,歌手,专辑,时长(秒),音源平台", ...rows].join("\n")}\n`;
}

/** 去掉 Windows 文件名不认的字符，什么都不剩就用 fallback */
export function fileNameFor(title: string, fallback = "歌单"): string {
  const invalid = /[\\/:*?"<>|\p{Cc}]/gu;
  if (!title.replace(invalid, "").replace(/[\s.]/g, "")) return fallback;
  return title.replace(invalid, "_").replace(/[\s.]+$/, "");
}

const FORMATS = {
  m3u8: { build: toM3U, type: "audio/x-mpegurl;charset=utf-8" },
  csv: { build: toCSV, type: "text/csv;charset=utf-8" },
};

export function downloadPlaylist(title: string, songs: Song[], format: PlaylistFormat): void {
  const { build, type } = FORMATS[format];
  const url = URL.createObjectURL(new Blob([build(songs)], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${fileNameFor(title)}.${format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
