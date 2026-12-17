import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/games/identity";
import { readSession } from "@/lib/games/session";
import { readProgress } from "@/lib/games/progress";
import { ProgressConflict, progressStore } from "@/lib/games/progress-sheet";
import { arcadeRelay } from "@/lib/games/relay";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const player = await currentPlayer();
  if (!player) return NextResponse.json({ error: "Connect Discord first." }, { status: 401 });
  try {
    if (Number(request.headers.get("content-length") || 0) > 16000) return NextResponse.json({ error: "Too large." }, { status: 413 });
    const input = await request.json();
    const session = readSession(input?.token);
    const evaluated = session && session.playerId === player.id ? readProgress(session, input.state) : null;
    if (!session || !evaluated || !Number.isSafeInteger(input.revision) || input.revision < 0 || input.revision > 100000) return NextResponse.json({ error: "Invalid game progress." }, { status: 400 });
    const store = progressStore();
    const saved = await store.save(player.id, session.game, input.token, evaluated.state, input.revision);
    if (saved.lastPostedRevision >= saved.revision) return NextResponse.json({ ok: true, alreadyPosted: true, points: readProgress(session, saved.state)?.points ?? 0 });
    const current = readProgress(session, saved.state)!;
    const response = await arcadeRelay({ operation: "score", player, game: session.game, score: current.points, elapsed: Math.floor((Date.now() - session.issuedAt) / 1000), moves: session.game === "puzzle" ? (current.state as { moves: number[] }).moves.length : undefined, pictureId: session.pictureId, completed: false, detail: current.detail, nonce: `exit:${session.id}:${saved.revision}` });
    if (!response.ok) throw new Error(`Score relay ${response.status}`);
    const result = await response.json();
    await store.markExit(player.id, session.game, input.token, saved.revision);
    return NextResponse.json({ ok: true, points: current.points, messageUrl: result.messageUrl });
  } catch (error) {
    if (error instanceof ProgressConflict) return NextResponse.json({ error: error.message }, { status: 409 });
    console.error("Could not share game progress:", error);
    return NextResponse.json({ error: "Could not share current points. Use Exit & Share again." }, { status: 502 });
  }
}
