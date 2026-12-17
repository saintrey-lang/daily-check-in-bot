import { currentPlayer } from "@/lib/games/identity";
import { discordPictureId } from "@/lib/games/games";
import { arcadeRelay } from "@/lib/games/relay";

export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!await currentPlayer()) return new Response("Sign in first", { status: 401 });
  const params = new URL(request.url).searchParams;
  const messageId = params.get("messageId") || "";
  const attachmentId = params.get("attachmentId") || "";
  if (!/^\d{17,20}$/.test(messageId) || !/^\d{17,20}$/.test(attachmentId)) return new Response("Invalid picture", { status: 400 });
  try {
    const response = await arcadeRelay({ operation: "picture", id: discordPictureId(messageId, attachmentId) });
    if (!response.ok || !response.body) return new Response("Picture unavailable", { status: 502 });
    return new Response(response.body, { headers: { "Content-Type": response.headers.get("content-type") || "image/png", "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" } });
  } catch { return new Response("Picture unavailable", { status: 502 }); }
}
