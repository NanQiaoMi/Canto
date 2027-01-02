import { NextRequest, NextResponse } from "next/server";
import { readQqPlaylists } from "@/lib/playlists/server/qqAccount";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const playlists = await readQqPlaylists(request.headers.get("x-qq-cookie") || "");
    if (!playlists) {
      return NextResponse.json({ message: "QQ 音乐没有登录", playlists: [] }, { status: 401 });
    }
    return NextResponse.json({ playlists });
  } catch (error) {
    console.warn("[api/qq/user/playlists]", error);
    return NextResponse.json({ message: "QQ 音乐没有回应", playlists: [] }, { status: 502 });
  }
}
