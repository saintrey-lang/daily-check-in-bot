import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/games/identity";

export async function GET() {
  return NextResponse.json({ player: await currentPlayer() }, { headers: { "Cache-Control": "no-store" } });
}
