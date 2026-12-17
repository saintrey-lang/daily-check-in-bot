import { NextResponse } from "next/server";
import { currentPlayer, SITE_ORIGIN } from "@/lib/games/identity";
import { arcadeRelay } from "@/lib/games/relay";
import { matchChampion } from "@/lib/soulmate/champions";
import { soulmateBannerToken } from "@/lib/soulmate/relay-token";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== SITE_ORIGIN) return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  const player = await currentPlayer();
  if (!player) return NextResponse.json({ error: "Connect Discord first." }, { status: 401 });
  try {
    const response = await arcadeRelay({ operation: "soulmate", player, champion: matchChampion(player.id).name, bannerToken: soulmateBannerToken(player) });
    if (!response.ok) throw new Error(`Soulmate relay ${response.status}`);
    const result = await response.json();
    if (typeof result.messageUrl !== "string") throw new Error("Discord message link missing");
    return NextResponse.json({ messageUrl: result.messageUrl, alreadyPosted: !!result.alreadyPosted }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not share soulmate banner:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "Could not send the banner to Discord. Please try again." }, { status: 502 });
  }
}
