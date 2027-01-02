import { NextRequest, NextResponse } from "next/server";
import {
  PlaylistError,
  readPublicPlaylist,
  resolvePlaylistLink,
} from "@/lib/playlists/server/publicPlaylists";
import { isSameOriginRequest } from "@/lib/sources/lx/server/sameOrigin";

export const dynamic = "force-dynamic";

/** 用分享链接读一个公开歌单，不需要登录 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ message: "只能从本站使用" }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  const link = typeof body?.link === "string" ? body.link.slice(0, 2000) : "";
  try {
    return NextResponse.json(await readPublicPlaylist(await resolvePlaylistLink(link)));
  } catch (error) {
    if (error instanceof PlaylistError) {
      return NextResponse.json({ message: error.message }, { status: 422 });
    }
    console.error("[/api/playlist/import]", error);
    return NextResponse.json({ message: "平台没有回应，过一会儿再试" }, { status: 502 });
  }
}
