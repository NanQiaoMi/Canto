/** 看文件开头认格式。要的是无损、给的不一定是，所以不信下载时选的音质 */
export function audioKindOf(data: ArrayBuffer | undefined): { ext: string; name: string } | null {
  if (!data || data.byteLength < 12) return null;
  const bytes = new Uint8Array(data, 0, 12);
  const text = String.fromCharCode(...bytes);
  if (text.startsWith("fLaC")) return { ext: "flac", name: "FLAC" };
  if (text.startsWith("RIFF")) return { ext: "wav", name: "WAV" };
  if (text.startsWith("OggS")) return { ext: "ogg", name: "OGG" };
  if (text.slice(4, 8) === "ftyp") return { ext: "m4a", name: "M4A" };
  if (text.startsWith("ID3")) return { ext: "mp3", name: "MP3" };
  if (bytes[0] !== 0xff || (bytes[1] & 0xe0) !== 0xe0) return null;
  // 后两位的「层」是 0 的是 AAC，不是 MP3
  return (bytes[1] & 0x06) === 0 ? { ext: "aac", name: "AAC" } : { ext: "mp3", name: "MP3" };
}
