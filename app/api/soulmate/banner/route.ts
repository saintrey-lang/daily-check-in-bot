import sharp from "sharp";
import { currentPlayer } from "@/lib/games/identity";
import { matchChampion } from "@/lib/soulmate/champions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function escapeXml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[character] || "");
}

async function imageFrom(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000), cache: "no-store" });
  if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) throw new Error(`Image unavailable (${response.status})`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > 12_000_000) throw new Error("Image too large");
  return bytes;
}

export async function GET(request: Request) {
  const player = await currentPlayer();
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

    const safeChampion = escapeXml(champion.name.toUpperCase());
    const safePlayer = escapeXml(player.name.slice(0, 40));
    const championSize = champion.name.length > 16 ? 65 : champion.name.length > 11 ? 80 : 104;
    const playerSize = player.name.length > 25 ? 35 : player.name.length > 17 ? 42 : 51;
    const overlay = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
      <defs>
        <linearGradient id="shade"><stop stop-color="#120919" stop-opacity=".99"/><stop offset=".31" stop-color="#21102e" stop-opacity=".92"/><stop offset=".57" stop-color="#290f32" stop-opacity=".55"/><stop offset="1" stop-color="#1b0b26" stop-opacity=".05"/></linearGradient>
        <linearGradient id="floor" x2="0" y2="1"><stop stop-color="#160b21" stop-opacity="0"/><stop offset="1" stop-color="#110915" stop-opacity=".87"/></linearGradient>
        <linearGradient id="prism"><stop stop-color="#ffc4da"/><stop offset=".28" stop-color="#f7e6ad"/><stop offset=".55" stop-color="#b9f9ff"/><stop offset=".82" stop-color="#d9b4ff"/><stop offset="1" stop-color="#f6bad8"/></linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#shade)"/>
      <rect y="650" width="1600" height="250" fill="url(#floor)"/>
      <path d="M1050 0 1600 0 1600 280Z M1230 900 1600 570 1600 900Z" fill="#c389ed" opacity=".12"/>
      <path d="M1120 0 1600 290 M1160 900 1600 545 M1340 0 1580 170" fill="none" stroke="url(#prism)" stroke-opacity=".62" stroke-width="3"/>
      <path d="M85 62 H1515 L1540 86 V814 L1515 838 H85 L60 814 V86Z" fill="none" stroke="url(#prism)" stroke-opacity=".8" stroke-width="3"/>
      <path d="M90 88 H395 M90 815 H1510" stroke="url(#prism)" stroke-width="5"/>
      <text x="94" y="146" fill="#fff4fa" font-family="DejaVu Sans,Arial,sans-serif" font-weight="800" font-size="27" letter-spacing="2">GOLDEN SPATULA</text>
      <text x="94" y="185" fill="#baf9f9" font-family="DejaVu Sans,Arial,sans-serif" font-weight="700" font-size="18" letter-spacing="7">PRISMATIC TOUR</text>
      <text x="1458" y="145" fill="#ebddf3" font-family="DejaVu Sans,Arial,sans-serif" font-size="42">✦</text>
      <path d="M95 256 H490" stroke="url(#prism)" stroke-width="2" opacity=".8"/>
      <text x="96" y="356" fill="#f3d2e9" font-family="DejaVu Sans,Arial,sans-serif" font-weight="700" font-size="21" letter-spacing="6">THE PRISM HAS CHOSEN</text>
      <text x="88" y="490" fill="url(#prism)" font-family="DejaVu Sans,Arial,sans-serif" font-weight="900" font-size="${championSize}" letter-spacing="-3">${safeChampion}</text>
      <text x="96" y="543" fill="#fff6fc" font-family="DejaVu Sans,Arial,sans-serif" font-weight="800" font-size="31" letter-spacing="3">YOUR SOULMATE CHAMPION</text>
      <path d="M95 600 H570" stroke="url(#prism)" stroke-width="2"/>
      <circle cx="153" cy="730" r="65" fill="#1e122e" stroke="url(#prism)" stroke-width="6"/>
      <text x="242" y="713" fill="#bff6f6" font-family="DejaVu Sans,Arial,sans-serif" font-weight="700" font-size="17" letter-spacing="5">MATCHED WITH</text>
      <text x="239" y="771" fill="#ffffff" font-family="DejaVu Sans,Arial,sans-serif" font-weight="800" font-size="${playerSize}">${safePlayer}</text>
      <text x="1145" y="793" fill="#e9dbe9" font-family="DejaVu Sans,Arial,sans-serif" font-weight="700" font-size="17" letter-spacing="3">A MATCH WRITTEN IN THE PRISM</text>
    </svg>`);
    const avatarCircle = await sharp(avatarImage).resize(116, 116, { fit: "cover" }).composite([{ input: Buffer.from('<svg width="116" height="116"><circle cx="58" cy="58" r="58" fill="white"/></svg>'), blend: "dest-in" }]).png().toBuffer();
    const banner = await sharp(artwork).resize(1600, 900, { fit: "cover", position: "centre" }).composite([
      { input: overlay, left: 0, top: 0 },
      { input: avatarCircle, left: 95, top: 672 },
    ]).png().toBuffer();

    const download = new URL(request.url).searchParams.has("download");
    return new Response(new Uint8Array(banner), { headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="golden-spatula-soulmate.png"`,
      "Cache-Control": "private, max-age=600",
      "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) {
    console.error("Soulmate banner failed:", error instanceof Error ? error.message : "unknown");
    return Response.json({ error: "The champion artwork could not load. Please try again." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
