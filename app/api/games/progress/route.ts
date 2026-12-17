import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/games/identity";
import { readSession } from "@/lib/games/session";
import { readProgress } from "@/lib/games/progress";
import { ProgressConflict, progressStore } from "@/lib/games/progress-sheet";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const player = await currentPlayer();
  if (!player) return NextResponse.json({ error: "Connect Discord first." }, { status: 401 });
  const game = new URL(request.url).searchParams.get("game");
  if (game !== "crosswords" && game !== "puzzle") return NextResponse.json({ error: "Choose a game." }, { status: 400 });
  try {
    const saved = await progressStore().get(player.id, game);
    const session = readSession(saved?.token);
    const value = session && session.playerId === player.id && session.game === game && !saved?.completed ? readProgress(session, saved?.state) : null;
    return NextResponse.json({ progress: value && saved ? { token: saved.token, pictureId: session?.pictureId, state: value.state, board: value.board, revision: saved.revision, points: value.points, startedAt: session?.issuedAt } : null }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load game progress:", error);
    return NextResponse.json({ error: "Could not load your progress." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const player = await currentPlayer();
  if (!player) return NextResponse.json({ error: "Connect Discord first." }, { status: 401 });
  try {
    if (Number(request.headers.get("content-length") || 0) > 16000) return NextResponse.json({ error: "Too large." }, { status: 413 });
    const input = await request.json();
    const session = readSession(input?.token);
    const evaluated = session && session.playerId === player.id ? readProgress(session, input.state) : null;
    if (!session || !evaluated || !Number.isSafeInteger(input.revision) || input.revision < 0 || input.revision > 100000) return NextResponse.json({ error: "Invalid game progress." }, { status: 400 });
    const saved = await progressStore().save(player.id, session.game, input.token, evaluated.state, input.revision);
    return NextResponse.json({ ok: true, revision: saved.revision, points: readProgress(session, saved.state)?.points ?? evaluated.points });
  } catch (error) {
    if (error instanceof ProgressConflict) return NextResponse.json({ error: error.message }, { status: 409 });
    console.error("Could not save game progress:", error);
    return NextResponse.json({ error: "Could not save progress." }, { status: 503 });
  }
}
