import { NextResponse } from "next/server";
import { cookieOptions, PLAYER_COOKIE } from "@/lib/games/identity";

export async function POST(request: Request) {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(PLAYER_COOKIE, "", cookieOptions(request, 0));
  return response;
}
