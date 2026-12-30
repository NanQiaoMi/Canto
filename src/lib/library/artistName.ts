/** 给人看的歌手名。文件里几位歌手用「;」隔开，界面上统一写成「、」 */
export const formatArtist = (artist?: string): string =>
  (artist ?? "")
    .split(/[;；]/)
    .map((name) => name.trim())
    .filter(Boolean)
    .join("、") || "未知歌手";
