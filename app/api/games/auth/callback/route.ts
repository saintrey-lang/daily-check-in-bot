import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { callbackUrl, cookieOptions, GAME_INTENT_COOKIE, PLAYER_AGE, PLAYER_COOKIE, playerToken, SITE_ORIGIN, STATE_COOKIE } from "@/lib/games/identity";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state") || "";
  const saved = (await cookies()).get(STATE_COOKIE)?.value || "";
  const failure = (message: string) => NextResponse.redirect(`${SITE_ORIGIN}/?gameError=${encodeURIComponent(message)}#community-games`);
  if (!/^[a-f\d]{48}$/.test(state) || !saved || saved.length !== state.length ||
    !timingSafeEqual(Buffer.from(state), Buffer.from(saved))) return failure("Discord sign-in expired. Please try again.");
  const code = url.searchParams.get("code");
  if (!code || code.length > 4000) return failure("Discord authorization was cancelled.");
  try {
    const tokenResponse = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: process.env.DISCORD_CLIENT_ID || "", client_secret: process.env.DISCORD_CLIENT_SECRET || "", grant_type: "authorization_code", code, redirect_uri: callbackUrl() }),
      cache: "no-store", signal: AbortSignal.timeout(10000),
    });
    if (!tokenResponse.ok) throw new Error(`Discord token exchange ${tokenResponse.status}`);
    const token = await tokenResponse.json();
    if (token.token_type?.toLowerCase() !== "bearer" || typeof token.access_token !== "string" || !String(token.scope || "").split(" ").includes("identify")) throw new Error("Discord identity scope missing");
    const userResponse = await fetch("https://discord.com/api/v10/users/@me", { headers: { Authorization: `Bearer ${token.access_token}` }, cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (!userResponse.ok) throw new Error(`Discord identity ${userResponse.status}`);
    const user = await userResponse.json();
    if (!/^\d{17,20}$/.test(user.id || "") || typeof user.username !== "string") throw new Error("Invalid Discord identity");
    const name = String(user.global_name || user.username).replace(/[\r\n<>@]/g, " ").trim().slice(0, 60) || "Player";
    const avatar = typeof user.avatar === "string" && /^[a-f\d_]{1,64}$/i.test(user.avatar) ? user.avatar : null;
    const selected = (await cookies()).get(GAME_INTENT_COOKIE)?.value;
    const destination = selected === "puzzle" || selected === "crosswords" ? `${SITE_ORIGIN}/games?game=${selected}` : `${SITE_ORIGIN}/#community-games`;
    const response = NextResponse.redirect(destination);
    response.cookies.set(STATE_COOKIE, "", cookieOptions(request, 0));
    response.cookies.set(GAME_INTENT_COOKIE, "", cookieOptions(request, 0));
    response.cookies.set(PLAYER_COOKIE, playerToken({ id: user.id, name, avatar }), cookieOptions(request, PLAYER_AGE));
    return response;
  } catch (error) {
    console.error("Community game OAuth failed:", error instanceof Error ? error.message : "unknown");
    return failure("Discord sign-in failed. Please try again.");
  }
}
