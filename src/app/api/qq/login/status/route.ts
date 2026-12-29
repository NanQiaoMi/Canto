import { NextRequest, NextResponse } from "next/server";
import { readQqAccount } from "@/lib/playlists/server/qqAccount";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const cookie = request.headers.get("x-qq-cookie") || "";
  if (!cookie) return NextResponse.json({ loggedIn: false });
  try {
    const account = await readQqAccount(cookie);
    if (!account) return NextResponse.json({ loggedIn: false });
    const { userId, nickname, avatarUrl } = account;
    return NextResponse.json({ loggedIn: true, userId, nickname, avatarUrl });
  } catch (error) {
    // 连不上 QQ 不等于登录失效
    console.warn("[api/qq/login/status]", error);
    return NextResponse.json({ message: "QQ 音乐没有回应" }, { status: 502 });
  }
}
