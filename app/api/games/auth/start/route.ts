import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { callbackUrl, cookieOptions, GAME_INTENT_COOKIE, STATE_COOKIE } from "@/lib/games/identity";

export const runtime = "nodejs";

export function GET(request: Request) {
  const clientId = process.env.DISCORD_CLIENT_ID;
  if (!clientId || !/^\d{17,20}$/.test(clientId) || !process.env.DISCORD_CLIENT_SECRET) {
    return NextResponse.json({ error: "Discord sign-in is not configured." }, { status: 503 });
  }
  const state = randomBytes(24).toString("hex");
  const target = new URL("https://discord.com/oauth2/authorize");
  target.search = new URLSearchParams({ client_id: clientId, redirect_uri: callbackUrl(), response_type: "code", scope: "identify", state }).toString();
  const response = NextResponse.redirect(target);
  response.cookies.set(STATE_COOKIE, state, cookieOptions(request, 10 * 60));
  const selected = new URL(request.url).searchParams.get("game");
  response.cookies.set(GAME_INTENT_COOKIE, selected === "puzzle" || selected === "crosswords" ? selected : "", cookieOptions(request, 10 * 60));
  return response;
}
