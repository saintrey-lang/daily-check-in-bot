import { createHmac, timingSafeEqual } from "node:crypto";
import type { Player } from "@/lib/games/identity";

function secret() {
  const key = process.env.COMMUNITY_GAME_RELAY_SECRET;
  if (!key || key.length < 32) throw new Error("Community game relay is not configured");
  return key;
}

function signature(payload: string) {
  return createHmac("sha256", secret()).update(`soulmate-banner\0${payload}`).digest();
}

export function soulmateBannerToken(player: Player) {
  const payload = Buffer.from(JSON.stringify({ ...player, expires: Date.now() + 2 * 60_000 })).toString("base64url");
  return `${payload}.${signature(payload).toString("base64url")}`;
}

export function readSoulmateBannerToken(token: string | null): Player | null {
  if (!token || token.length > 700) return null;
  const [payload, mac, extra] = token.split(".");
  if (!payload || !mac || extra) return null;
  const actual = Buffer.from(mac, "base64url");
  const expected = signature(payload);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!/^\d{17,20}$/.test(data.id) || typeof data.name !== "string" || data.name.length > 80 ||
      (data.avatar !== null && (typeof data.avatar !== "string" || !/^[a-f\d_]{1,64}$/i.test(data.avatar))) ||
      !Number.isSafeInteger(data.expires) || data.expires < Date.now() || data.expires > Date.now() + 2 * 60_000) return null;
    return { id: data.id, name: data.name, avatar: data.avatar };
  } catch { return null; }
}
