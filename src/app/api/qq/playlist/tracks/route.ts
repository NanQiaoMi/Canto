import { NextRequest, NextResponse } from "next/server";
import { PlaylistError, readQq } from "@/lib/playlists/server/publicPlaylists";
import { clean } from "@/lib/sources/lx/server/platformData";

export const dynamic = "force-dynamic";

/** 已登录的 QQ 歌单，私密歌单也读得到；歌曲保留 QQ 自己的编号，用会员身份取链接 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id") || "";
  const offset = Math.max(0, Number(searchParams.get("offset")) || 0);
  const limit = Math.min(2000, Math.max(1, Number(searchParams.get("limit")) || 100));
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ message: "歌单编号不对", songs: [] }, { status: 400 });
  }
  try {
    const { songs, total } = await readQq(id, request.headers.get("x-qq-cookie") || "");
    const page = songs.slice(offset, offset + limit).map((song) => ({
      id: song.id,
      title: clean(song.title),
      artist: song.artist || "未知歌手",
      album: clean(song.album),
      duration: song.duration,
      cover: song.cover || "/default-cover.svg",
      source: "qq",
    }));
    const hasMore = offset + page.length < songs.length;
    return NextResponse.json({ songs: page, trackCount: total, hasMore });
  } catch (error) {
    const message = error instanceof PlaylistError ? error.message : "QQ 音乐没有回应";
    return NextResponse.json({ message, songs: [] }, { status: 502 });
  }
}
