import sharp from "sharp";
import { currentPlayer } from "@/lib/games/identity";
import { matchChampion } from "@/lib/soulmate/champions";
import { renderSoulmateBanner } from "@/lib/soulmate/banner";
import { readSoulmateBannerToken } from "@/lib/soulmate/relay-token";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function imageFrom(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000), cache: "no-store" });
  const mime = response.headers.get("content-type")?.split(";")[0] || "";
  if (!response.ok || !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(mime)) throw new Error(`Image unavailable (${response.status})`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > 12_000_000) throw new Error("Image too large");
  // The image renderer accepts PNG reliably, including for Drive's WebP previews.
  const png = await sharp(bytes).png().toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}

export async function GET(request: Request) {
  const relayToken = new URL(request.url).searchParams.get("relay");
  const player = relayToken ? readSoulmateBannerToken(relayToken) : await currentPlayer();
  if (!player) return Response.json({ error: "Connect Discord to reveal your soulmate." }, { status: 401, headers: { "Cache-Control": "no-store" } });

  const champion = matchChampion(player.id);
  const avatar = player.avatar
    ? `https://cdn.discordapp.com/avatars/${player.id}/${player.avatar}.png?size=256`
    : `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(player.id) >> 22n) % 6n)}.png`;

  try {
    const [artwork, avatarImage] = await Promise.all([
      imageFrom(`https://drive.google.com/thumbnail?id=${champion.id}&sz=w1600`),
      imageFrom(avatar),
    ]);
    return renderSoulmateBanner({ artwork, avatarImage, champion: champion.name, player: player.name, download: new URL(request.url).searchParams.has("download") });
  } catch (error) {
    console.error("Soulmate banner failed:", error instanceof Error ? error.message : "unknown");
    return Response.json({ error: "The champion artwork could not load. Please try again." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
