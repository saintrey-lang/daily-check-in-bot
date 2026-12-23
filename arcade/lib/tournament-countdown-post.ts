import { createHash } from "node:crypto";
import { tournamentCountdownCaption } from "./tournament-countdown-caption";
import { tournamentCountdownBanner } from "./tournament-countdown-banner";

const CHANNEL = "1585136571214991481";
const GUILD = "1293483684888055840";
type Kind = "daily" | "weekly" | "monthly";
export type CountdownRelay = {
  kind: Kind; title: string; description: string; startsAt: string; endsAt: string;
  messageId: string; revision: string; enabled: boolean;
};

export function validCountdownRelay(value: unknown): value is CountdownRelay {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return ["daily", "weekly", "monthly"].includes(String(item.kind)) &&
    typeof item.title === "string" && item.title.length <= 80 &&
    typeof item.description === "string" && item.description.length <= 500 &&
    typeof item.startsAt === "string" && typeof item.endsAt === "string" &&
    (!item.enabled || (Number.isFinite(Date.parse(item.startsAt)) && Number.isFinite(Date.parse(item.endsAt)) &&
      Date.parse(item.endsAt) > Date.parse(item.startsAt))) &&
    typeof item.enabled === "boolean" && typeof item.revision === "string" && item.revision.length <= 100 &&
    typeof item.messageId === "string" && (!item.messageId || /^\d{17,20}$/.test(item.messageId));
}

async function recentMessageId(token: string, kind: Kind): Promise<string> {
  const headers = { Authorization: `Bot ${token}` };
  const [response, identity] = await Promise.all([
    fetch(`https://discord.com/api/v10/channels/${CHANNEL}/messages?limit=100`, { headers, signal: AbortSignal.timeout(10000) }),
    fetch("https://discord.com/api/v10/users/@me", { headers, signal: AbortSignal.timeout(10000) }),
  ]);
  if (!response.ok || !identity.ok) return "";
  const bot: { id?: string } = await identity.json();
  const messages: Array<{ id?: string; author?: { id?: string }; embeds?: Array<{ footer?: { text?: string } }> }> = await response.json();
  const footer = `GOLDEN SPATULA COUNTDOWN • ${kind}`;
  return messages.find((message) => message.author?.id === bot.id && message.embeds?.[0]?.footer?.text === footer)?.id || "";
}

export async function postTournamentCountdown(item: CountdownRelay): Promise<{ messageId: string; messageUrl: string }> {
  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token) throw new Error("Discord bot token is not configured.");
  const base = `https://discord.com/api/v10/channels/${CHANNEL}/messages`;
  let existing = item.messageId || await recentMessageId(token, item.kind);
  const filename = `prismatic-${item.kind}-tournament.png`;
  const banner = await tournamentCountdownBanner(item);
  const start = Math.floor(Date.parse(item.startsAt) / 1000);
  const end = Math.floor(Date.parse(item.endsAt) / 1000);
  const description = item.enabled
    ? [item.description, `**Starts** <t:${start}:F> · <t:${start}:R>`, `**Ends** <t:${end}:F> · <t:${end}:R>`].filter(Boolean).join("\n\n")
    : "This tournament countdown is paused. The next schedule will appear here when an admin publishes it.";
  const formFor = (editing: boolean) => {
    const form = new FormData();
    form.append("files[0]", new Blob([new Uint8Array(banner)], { type: "image/png" }), filename);
    form.append("payload_json", JSON.stringify({
      content: tournamentCountdownCaption(item),
      embeds: [{ title: item.title || "Tournament schedule", description, color: 0xb9eee7,
        image: { url: `attachment://${filename}` },
        footer: { text: `GOLDEN SPATULA COUNTDOWN • ${item.kind}` } }],
      attachments: [{ id: 0, filename }],
      allowed_mentions: { parse: [] },
      ...(!editing ? { nonce: createHash("sha256").update(`tournament:${item.kind}:${item.revision}`).digest("hex").slice(0, 24),
        enforce_nonce: true } : {}),
    }));
    return form;
  };
  const send = (id: string) => fetch(`${base}${id ? `/${id}` : ""}`, {
    method: id ? "PATCH" : "POST", headers: { Authorization: `Bot ${token}` },
    body: formFor(Boolean(id)), signal: AbortSignal.timeout(20000),
  });
  let response = await send(existing);
  if (existing && response.status === 404) {
    existing = "";
    response = await send("");
  }
  if (!response.ok) throw new Error(`Discord countdown ${existing ? "edit" : "post"} returned ${response.status}`);
  const result: { id?: string } = await response.json();
  if (!result.id || !/^\d{17,20}$/.test(result.id)) throw new Error("Discord countdown message ID is missing.");
  return { messageId: result.id, messageUrl: `https://discord.com/channels/${GUILD}/${CHANNEL}/${result.id}` };
}
