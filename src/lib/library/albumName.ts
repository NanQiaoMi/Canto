/** 写在歌名旁边的专辑名。单曲的专辑常和歌名一样，那就不再写一遍 */
export const albumBeside = ({ title, album }: { title?: string; album?: string }): string => {
  const plain = (text?: string) => (text ?? "").trim().toLowerCase();
  return plain(album) === plain(title) ? "" : (album ?? "").trim();
};
