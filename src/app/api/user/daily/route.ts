import { NextRequest, NextResponse } from "next/server";
import { neteaseWeApiRequest } from "@/lib/netease/request";
import { at, fromNeteaseSong, list, toSong } from "@/lib/sources/lx/server/platformData";

export const dynamic = "force-dynamic";

/** 网易云给这个账号的每日推荐，必须登录 */
export async function GET(request: NextRequest) {
  const cookie = request.headers.get("x-netease-cookie") || "";
  if (!cookie) return NextResponse.json({ message: "网易云没有登录", songs: [] }, { status: 401 });
  try {
    const uri = "/api/v3/discovery/recommend/songs";
    const { body } = await neteaseWeApiRequest(uri, {}, { cookie });
    const songs = list(at(body, "data", "dailySongs")).map((song) =>
      toSong("wy", fromNeteaseSong(song))
    );
    if (songs.length === 0) {
      return NextResponse.json({ message: "网易云没给每日推荐", songs }, { status: 502 });
    }
    return NextResponse.json({ songs });
  } catch (error) {
    console.warn("[api/user/daily]", error);
    return NextResponse.json({ message: "网易云没有回应", songs: [] }, { status: 502 });
  }
}
