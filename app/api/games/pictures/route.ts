import { NextResponse } from "next/server";
import { currentPlayer } from "@/lib/games/identity";
import { puzzlePictures } from "@/lib/games/games";
import { arcadeRelay } from "@/lib/games/relay";

export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!await currentPlayer()) return NextResponse.json({ error: "Connect Discord first." }, { status: 401 });
  const before = new URL(request.url).searchParams.get("before");
  if (before && !/^\d{17,20}$/.test(before)) return NextResponse.json({ error: "Invalid page." }, { status: 400 });
  try {
    const response = await arcadeRelay({ operation: "pictures", ...(before ? { before } : {}) });
    if (!response.ok) throw new Error(`Picture relay ${response.status}`);
    const result = await response.json();
    return NextResponse.json({ ...result, pictures: result.pictures.map((picture: { src: string }) => ({ ...picture, src: picture.src.replace(/^\/api\/puzzle-image\?/, "/api/games/picture?") })) }, { headers: { "Cache-Control": "private, max-age=60" } });
  } catch (error) {
    console.error("Could not load community pictures:", error);
    return NextResponse.json({ pictures: before ? [] : puzzlePictures, nextBefore: null, warning: "Discord channel pictures are temporarily unavailable." });
  }
}
