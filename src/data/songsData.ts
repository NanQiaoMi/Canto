import { DEMO_COVERS } from "@/lib/media/demoCovers";
import { Song } from "@/types/song";

export const songsData: Song[] = [
  {
    id: "186016",
    title: "晴天",
    artist: "周杰伦",
    album: "叶惠美",
    cover: DEMO_COVERS.qingtian,
    audioUrl: "https://music.163.com/song/media/outer/url?id=186016.mp3",
    duration: 269,
    source: "demo",
    addedAt: Date.now(),
    playCount: 0,
  },
  {
    id: "185706",
    title: "七里香",
    artist: "周杰伦",
    album: "七里香",
    cover: DEMO_COVERS.qilixiang,
    audioUrl: "https://music.163.com/song/media/outer/url?id=185706.mp3",
    duration: 299,
    source: "demo",
    addedAt: Date.now() - 86400000,
    playCount: 0,
  },
  {
    id: "1330348068",
    title: "起风了",
    artist: "买辣椒也用券",
    album: "起风了",
    cover: DEMO_COVERS.qifengle,
    audioUrl: "https://music.163.com/song/media/outer/url?id=1330348068.mp3",
    duration: 325,
    source: "demo",
    addedAt: Date.now() - 172800000,
    playCount: 0,
  },
  {
    id: "185827",
    title: "稻香",
    artist: "周杰伦",
    album: "魔杰座",
    cover: DEMO_COVERS.daoxiang,
    audioUrl: "https://music.163.com/song/media/outer/url?id=185827.mp3",
    duration: 223,
    source: "demo",
    addedAt: Date.now() - 259200000,
    playCount: 0,
  },
];

export function searchSongs(query: string, songs: Song[]): Song[] {
  const lowerQuery = query.toLowerCase();
  return songs.filter(
    (song) =>
      song.title.toLowerCase().includes(lowerQuery) ||
      song.artist.toLowerCase().includes(lowerQuery) ||
      (song.album && song.album.toLowerCase().includes(lowerQuery))
  );
}

export function getSongsByArtist(artist: string, songs: Song[]): Song[] {
  return songs.filter((song) => song.artist.toLowerCase().includes(artist.toLowerCase()));
}

export function getSongsByAlbum(album: string, songs: Song[]): Song[] {
  return songs.filter(
    (song) => song.album && song.album.toLowerCase().includes(album.toLowerCase())
  );
}

export function filterSongsByArtist(artist: string, songs: Song[]): Song[] {
  return songs.filter((song) => song.artist.toLowerCase() === artist.toLowerCase());
}

export function filterSongsByAlbum(album: string, songs: Song[]): Song[] {
  return songs.filter((song) => song.album && song.album.toLowerCase() === album.toLowerCase());
}
