import { createHmac } from "node:crypto";

const ARCADE_ORIGIN = "https://golden-spatula-arcade.vercel.app";

export async function arcadeRelay(input: Record<string, unknown>): Promise<Response> {
  const key = process.env.COMMUNITY_GAME_RELAY_SECRET;
  if (!key || key.length < 32) throw new Error("Community game relay is not configured");
  const body = JSON.stringify(input);
  const stamp = Date.now().toString();
  const signature = createHmac("sha256", key).update(`${stamp}.${body}`).digest("hex");
  return fetch(`${ARCADE_ORIGIN}/api/site-relay`, {
    method: "POST", headers: { "Content-Type": "application/json", "X-Game-Time": stamp, "X-Game-Signature": signature },
    body, cache: "no-store", signal: AbortSignal.timeout(15000),
  });
}
