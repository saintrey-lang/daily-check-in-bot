import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/games/identity";
import { verifyCrossword, verifyPuzzle } from "@/lib/games/games";
import { readSession } from "@/lib/games/session";
import { progressStore } from "@/lib/games/progress-sheet";
import { arcadeRelay } from "@/lib/games/relay";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const player = await currentPlayer();
  if (!player) return NextResponse.json({ error: "Connect Discord first." }, { status: 401 });
  try {
    if (Number(request.headers.get("content-length") || 0) > 16000) return NextResponse.json({ error: "Too large." }, { status: 413 });
    const input = await request.json();
    const session = readSession(input?.token);
    if (!session || session.playerId !== player.id) return NextResponse.json({ error: "Game session expired." }, { status: 400 });
    const elapsed = Math.floor((Date.now() - session.issuedAt) / 1000);
    if (elapsed < (session.game === "puzzle" ? 8 : 15)) return NextResponse.json({ error: "Finish playing before posting." }, { status: 400 });
    if (!(session.game === "crosswords" ? verifyCrossword(input.letters) : verifyPuzzle(session.seed, input.moves))) return NextResponse.json({ error: "That game is not complete yet." }, { status: 400 });
    const store = progressStore();
    const saved = await store.get(player.id, session.game);
    if (!saved || saved.token !== input.token || saved.completed) return NextResponse.json({ error: "This game has already been submitted or replaced." }, { status: 409 });
    const moves = session.game === "puzzle" ? (input.moves as number[]).length : undefined;
    const score = session.game === "crosswords" ? Math.max(100, 1200 - elapsed * 4) : Math.max(100, 1400 - elapsed * 4 - (moves || 0) * 7);
    const response = await arcadeRelay({ operation: "score", player, game: session.game, score, elapsed, moves, pictureId: session.pictureId, completed: true, detail: "completed", nonce: `complete:${session.id}` });
    if (!response.ok) throw new Error(`Score relay ${response.status}`);
    const result = await response.json();
    await store.markComplete(player.id, session.game, input.token);
    return NextResponse.json({ score, elapsed, moves, messageUrl: result.messageUrl }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not submit community score:", error);
    return NextResponse.json({ error: "Could not post the score to Discord. Please try again." }, { status: 502 });
  }
}
