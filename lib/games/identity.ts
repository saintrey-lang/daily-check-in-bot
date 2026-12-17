import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const PLAYER_COOKIE = "gs_community_player";
export const STATE_COOKIE = "gs_community_oauth_state";
export const GAME_INTENT_COOKIE = "gs_community_game_intent";
export const SITE_ORIGIN = "https://project-efp65.vercel.app";
export const PLAYER_AGE = 30 * 24 * 60 * 60;
export type Player = { id: string; name: string; avatar: string | null };

function key() {
  const value = process.env.ADMIN_SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("Community game signing secret is missing");
  return value;
}

function signature(payload: string) {
  return createHmac("sha256", key()).update(`community-game-player\0${payload}`).digest();
}

export function playerToken(player: Player): string {
  const payload = Buffer.from(JSON.stringify({ ...player, expires: Date.now() + PLAYER_AGE * 1000 })).toString("base64url");
  return `${payload}.${signature(payload).toString("base64url")}`;
}

export function readPlayer(value?: string): Player | null {
  if (!value || value.length > 700) return null;
  const [payload, mac, extra] = value.split(".");
  if (!payload || !mac || extra) return null;
  const actual = Buffer.from(mac, "base64url");
  const expected = signature(payload);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!/^\d{17,20}$/.test(data.id) || typeof data.name !== "string" || data.name.length > 80 ||
      (data.avatar !== null && (typeof data.avatar !== "string" || !/^[a-f\d_]{1,64}$/i.test(data.avatar))) ||
      !Number.isFinite(data.expires) || data.expires < Date.now() || data.expires > Date.now() + PLAYER_AGE * 1000) return null;
    return { id: data.id, name: data.name, avatar: data.avatar };
  } catch { return null; }
}

export async function currentPlayer() {
  return readPlayer((await cookies()).get(PLAYER_COOKIE)?.value);
}

export function cookieOptions(request: Request, maxAge: number) {
  return { httpOnly: true, secure: new URL(request.url).protocol === "https:", sameSite: "lax" as const, path: "/", maxAge };
}

export function callbackUrl() {
  return `${SITE_ORIGIN}/api/games/auth/callback`;
}
