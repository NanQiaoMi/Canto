import { NextResponse } from "next/server";
import { readCharts } from "@/lib/playlists/server/charts";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await readCharts());
}
