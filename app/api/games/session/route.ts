import { NextResponse } from "next/server";
import { boardForSeed, parseDiscordPictureId, validPuzzlePictureId, type Game, type PuzzlePictureId } from "@/lib/games/games";
import { currentPlayer } from "@/lib/games/identity";
import { createSession } from "@/lib/games/session";
import { progressStore } from "@/lib/games/progress-sheet";
import { arcadeRelay } from "@/lib/games/relay";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const player = await currentPlayer();
  if (!player) return NextResponse.json({ error: "Connect your Discord account first." }, { status: 401 });
  try {
    const input = await request.json();
    const game = input?.game;
    const pictureId = (input?.pictureId ?? 1) as PuzzlePictureId;
    if (game !== "crosswords" && game !== "puzzle" || (game === "puzzle" && !validPuzzlePictureId(pictureId))) return NextResponse.json({ error: "Choose a valid game and picture." }, { status: 400 });
    if (game === "puzzle" && parseDiscordPictureId(pictureId)) {
      const response = await arcadeRelay({ operation: "picture", id: pictureId });
      if (!response.ok) return NextResponse.json({ error: "That Discord picture is no longer available." }, { status: 404 });
    }
    const { token, session } = createSession(game as Game, player.id, pictureId);
    await progressStore().replace(player.id, game as Game, token, game === "puzzle" ? { moves: [] } : { letters: {} });
    return NextResponse.json({ token, board: game === "puzzle" ? boardForSeed(session.seed) : undefined }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not start community game:", error);
    return NextResponse.json({ error: "Could not start the game. Please try again." }, { status: 503 });
  }
}
