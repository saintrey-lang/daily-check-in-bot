import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { channelAttachment, channelPictures } from "@/lib/puzzle-channel";
import { parseDiscordPictureId, puzzlePictures } from "@/lib/games";
import { scoreCard } from "@/lib/site-score-card";
import { soulmatePostsStore, SOULMATE_DESIGN_VERSION } from "@/lib/soulmate-posts-sheet";
import { postTournamentCountdown, validCountdownRelay } from "@/lib/tournament-countdown-post";

export const runtime = "nodejs";
export const maxDuration = 60;
const SCORE_CHANNEL = "1573345901513146448";
const GUILD = "1293483684888055840";
const ARCADE_ORIGIN = "https://golden-spatula-arcade.vercel.app";
const IMAGE_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };

function error(message: string, status: number) { return Response.json({ error: message }, { status }); }

async function picture(id: unknown): Promise<{ bytes: Buffer; mime: string; extension: string }> {
  if (id === 1 || id === 2) {
    const extension = id === 1 ? "webp" : "png";
    const response = await fetch(`${ARCADE_ORIGIN}/puzzle-${id}.${extension}`, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error("Static puzzle picture is unavailable");
    return { bytes: Buffer.from(await response.arrayBuffer()), mime: id === 1 ? "image/webp" : "image/png", extension };
  }
  const parsed = parseDiscordPictureId(id);
  if (!parsed) throw new Error("Invalid picture");
  const attachment = await channelAttachment(id);
  if (!attachment) throw new Error("Puzzle picture is unavailable");
  const response = await fetch(attachment.url, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error("Picture could not be downloaded");
  const mime = (response.headers.get("content-type") || "").split(";")[0].toLowerCase();
  if (!IMAGE_TYPES[mime]) throw new Error("Unsupported image");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > 4_000_000) throw new Error("Picture is too large");
  return { bytes, mime, extension: IMAGE_TYPES[mime] };
}

export async function POST(request: Request) {
  const key = process.env.COMMUNITY_GAME_RELAY_SECRET;
  const stamp = request.headers.get("x-game-time") || "";
  const signature = request.headers.get("x-game-signature") || "";
  if (!key || key.length < 32 || !/^\d{13}$/.test(stamp) || Math.abs(Date.now() - Number(stamp)) > 60_000 || !/^[a-f\d]{64}$/.test(signature)) return error("Unauthorized", 401);
  const body = await request.text();
  if (body.length > 12000) return error("Too large", 413);
  const expected = createHmac("sha256", key).update(`${stamp}.${body}`).digest();
  const actual = Buffer.from(signature, "hex");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return error("Unauthorized", 401);
  try {
    const input = JSON.parse(body);
    if (input.operation === "pictures") {
      if (input.before && !/^\d{17,20}$/.test(input.before)) return error("Invalid page", 400);
      const result = await channelPictures(input.before);
      return Response.json({ pictures: input.before ? result.pictures : [...puzzlePictures, ...result.pictures], nextBefore: result.nextBefore });
    }
    if (input.operation === "picture") {
      const image = await picture(input.id);
      return new Response(new Uint8Array(image.bytes), { headers: { "Content-Type": image.mime, "Cache-Control": "private, max-age=300" } });
    }
    if (input.operation === "tournament-countdown") {
      if (!validCountdownRelay(input.countdown)) return error("Invalid tournament countdown", 400);
      return Response.json(await postTournamentCountdown(input.countdown));
    }
    if (input.operation === "soulmate") {
      const { player, champion, bannerToken } = input;
      if (!/^\d{17,20}$/.test(player?.id || "") || typeof player.name !== "string" || player.name.length > 80 ||
        typeof champion !== "string" || champion.length < 1 || champion.length > 80 || /[\r\n<>@]/.test(champion) ||
        typeof bannerToken !== "string" || bannerToken.length > 700 || !/^[A-Za-z0-9_.-]+$/.test(bannerToken)) return error("Invalid soulmate request", 400);
      const store = soulmatePostsStore();
      const existing = await store.get(player.id);
      if (existing && existing.version >= SOULMATE_DESIGN_VERSION) return Response.json({ messageUrl: existing.messageUrl, alreadyPosted: true });
      const image = await fetch(`https://project-efp65.vercel.app/api/soulmate/banner?relay=${encodeURIComponent(bannerToken)}`, { signal: AbortSignal.timeout(30000), cache: "no-store" });
      if (!image.ok || image.headers.get("content-type")?.split(";")[0] !== "image/png") throw new Error(`Soulmate banner fetch ${image.status}`);
      const bytes = Buffer.from(await image.arrayBuffer());
      if (!bytes.length || bytes.length > 8_000_000) throw new Error("Soulmate banner too large");
      const filename = "prismatic-soulmate-champion.png";
      const priorId = existing?.messageUrl.match(new RegExp(`^https://discord\\.com/channels/${GUILD}/${SCORE_CHANNEL}/(\\d{17,20})$`))?.[1];
      if (existing && !priorId) throw new Error("Invalid saved Discord message URL");
      const formFor = (editing: boolean) => {
        const form = new FormData();
        form.append("files[0]", new Blob([new Uint8Array(bytes)], { type: "image/png" }), filename);
        form.append("payload_json", JSON.stringify({
          content: `<@${player.id}> found their Soulmate Champion: **${champion}** ✦`,
          embeds: [{ title: "Golden Spatula · Prismatic Tour", image: { url: `attachment://${filename}` }, color: 0xc0a9f5 }],
          attachments: [{ id: 0, filename }],
          allowed_mentions: editing ? { parse: [] } : { parse: [], users: [player.id] },
          ...(!editing ? { nonce: createHash("sha256").update(`soulmate:${player.id}`).digest("hex").slice(0, 24), enforce_nonce: true } : {}),
        }));
        return form;
      };
      const token = process.env.DISCORD_BOT_TOKEN;
      if (!token) throw new Error("Bot token missing");
      const endpoint = `https://discord.com/api/v10/channels/${SCORE_CHANNEL}/messages`;
      let posted = await fetch(`${endpoint}${priorId ? `/${priorId}` : ""}`, { method: priorId ? "PATCH" : "POST", headers: { Authorization: `Bot ${token}` }, body: formFor(Boolean(priorId)), signal: AbortSignal.timeout(15000) });
      // A previously posted message may have been removed. Replace only that missing post.
      if (priorId && posted.status === 404) posted = await fetch(endpoint, { method: "POST", headers: { Authorization: `Bot ${token}` }, body: formFor(false), signal: AbortSignal.timeout(15000) });
      if (!posted.ok) throw new Error(`Discord soulmate ${priorId ? "update" : "post"} ${posted.status}`);
      const result = await posted.json();
      const messageUrl = `https://discord.com/channels/${GUILD}/${SCORE_CHANNEL}/${result.id}`;
      await store.save(player.id, champion, messageUrl);
      return Response.json({ messageUrl, alreadyPosted: Boolean(existing && priorId === result.id) });
    }
    if (input.operation !== "score") return error("Unknown operation", 400);
    const { player, game, score, elapsed, moves, pictureId, completed, detail, nonce } = input;
    if (!/^\d{17,20}$/.test(player?.id || "") || typeof player.name !== "string" || player.name.length > 80 ||
      !["crosswords", "puzzle"].includes(game) || !Number.isInteger(score) || score < 0 || score > 1400 ||
      !Number.isInteger(elapsed) || elapsed < 0 || elapsed > 30 * 24 * 3600 ||
      (moves !== undefined && (!Number.isInteger(moves) || moves < 0 || moves > 1000)) ||
      (game === "puzzle" && pictureId !== 1 && pictureId !== 2 && !parseDiscordPictureId(pictureId)) ||
      typeof completed !== "boolean" || typeof detail !== "string" || detail.length > 120 ||
      typeof nonce !== "string" || !/^[a-z0-9:.-]{5,100}$/.test(nonce)) return error("Invalid score", 400);
    const card = await scoreCard({ name: player.name, game, score, elapsed, moves, completed });
    const form = new FormData();
    const attachments: Array<{ id: number; filename: string }> = [{ id: 0, filename: "christmas-prismatic-score.png" }];
    form.append("files[0]", new Blob([new Uint8Array(card)], { type: "image/png" }), attachments[0].filename);
    const embeds: Array<{ title: string; image: { url: string }; color: number }> = [];
    if (game === "puzzle") {
      const image = await picture(pictureId ?? 1);
      const filename = `puzzle-picture.${image.extension}`;
      attachments.push({ id: 1, filename });
      form.append("files[1]", new Blob([new Uint8Array(image.bytes)], { type: image.mime }), filename);
      embeds.push({ title: "Puzzle picture", image: { url: `attachment://${filename}` }, color: 0xc0a9f5 });
    }
    const message = [
      `<@${player.id}> **${completed ? "completed" : "saved"} the ${game === "puzzle" ? "Picture Puzzle" : "Crossword"}!** 🎄`,
      `Score: **${score.toLocaleString("en-US")}** · Time: **${Math.floor(elapsed / 60)}m ${elapsed % 60}s**${moves === undefined ? "" : ` · Moves: **${moves}**`}`,
      completed ? "Prismatic Tour holiday score card attached." : `Current points: ${detail}. Progress saved for the next visit.`,
    ].join("\n");
    form.append("payload_json", JSON.stringify({ content: message, embeds, attachments, allowed_mentions: { parse: [], users: [player.id] }, nonce: createHash("sha256").update(nonce).digest("hex").slice(0, 24), enforce_nonce: true }));
    const token = process.env.DISCORD_BOT_TOKEN;
    if (!token) throw new Error("Bot token missing");
    const posted = await fetch(`https://discord.com/api/v10/channels/${SCORE_CHANNEL}/messages`, {
      method: "POST", headers: { Authorization: `Bot ${token}` }, body: form, signal: AbortSignal.timeout(15000),
    });
    if (!posted.ok) throw new Error(`Discord score post ${posted.status}`);
    const result = await posted.json();
    return Response.json({ messageUrl: `https://discord.com/channels/${GUILD}/${SCORE_CHANNEL}/${result.id}` });
  } catch (caught) {
    console.error("Community game relay failed:", caught instanceof Error ? caught.message : "unknown");
    return error("Game service is temporarily unavailable", 503);
  }
}

