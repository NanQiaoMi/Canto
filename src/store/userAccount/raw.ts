// 平台接口返回的原始字段，只给 helpers 做转换用

/** 云歌单接口的原始返回项（外部 JSON，字段可选） */
export interface RawCloudPlaylist {
  id?: string | number;
  name?: string;
  coverImgUrl?: string;
  cover?: string;
  trackCount?: number;
  songCount?: number;
  playCount?: number;
  specialType?: number;
  isHeart?: boolean;
  description?: string;
}

/** 歌单曲目接口的原始返回项（外部 JSON，字段可选） */
export interface RawPlaylistSong {
  id?: string | number;
  songmid?: string;
  hash?: string;
  name?: string;
  title?: string;
  artist?: string;
  artists?: { name?: string }[];
  album?: string;
  albumName?: string;
  duration?: number;
  cover?: string;
  picUrl?: string;
  albumPic?: string;
  url?: string;
}
