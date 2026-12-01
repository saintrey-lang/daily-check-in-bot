import { Client } from "discord.js";
import { localDateAt } from "../lib/checkin/core";
import { reconstructMemberCounts, reportingDates, type MemberLogEvent } from "../lib/community/member-history";
import { StatsSheetsStore } from "../lib/stats/sheets";

const defaultLogChannelId = "1296159699145592913";
const joinColor = 4437377;
const leaveColor = 16729871;

/** Rebuild dated totals from the server's join/leave log, without storing member identities. */
export async function backfillMemberHistory(client: Client, guildId: string, store: StatsSheetsStore, timeZone: string): Promise<void> {
  const floor = process.env.COMMUNITY_MEMBER_BACKFILL_FROM?.trim() || "2026-08-01";
  const channelId = process.env.DISCORD_MEMBER_LOG_CHANNEL_ID?.trim() || defaultLogChannelId;
  const dates = reportingDates(floor, localDateAt(new Date(), timeZone));
  const existing = new Set((await store.readMemberSnapshots()).map(({ date }) => date));
  const missing = dates.filter((date) => !existing.has(date));
  if (!missing.length) return;

  const guild = await client.guilds.fetch({ guild: guildId, withCounts: true, force: true });
  const current = guild.approximateMemberCount;
  if (!Number.isSafeInteger(current) || current === null || current < 0) throw new Error("Discord did not provide a member count.");
  const anchor = new Date();
  const channel = await client.channels.fetch(channelId);
  if (!channel?.isTextBased() || !("guildId" in channel) || channel.guildId !== guildId || !("messages" in channel)) {
    throw new Error("The configured member log is not a readable server text channel.");
  }

  const events: MemberLogEvent[] = [];
  let before: string | undefined;
  let oldest = localDateAt(anchor, timeZone);
  let unknown = 0;
  let pages = 0;
  while (pages < 2_000) {
    const messages = [...(await channel.messages.fetch({ limit: 100, before })).values()]
      .sort((a, b) => b.createdTimestamp - a.createdTimestamp);
    if (!messages.length) break;
    pages++;
    let crossed = false;
    for (const message of messages) {
      const date = localDateAt(message.createdAt, timeZone);
      oldest = date;
      if (date <= missing[0]) { crossed = true; break; }
      if (message.createdAt > anchor) continue;
      const color = message.embeds[0]?.color;
      if (color === joinColor || color === leaveColor) {
        events.push({ date, kind: color === joinColor ? "join" : "leave" });
      } else unknown++;
    }
    if (crossed || messages.length < 100) break;
    before = messages[messages.length - 1].id;
  }

  // A date before the oldest accessible log would omit an unknown number of changes.
  const covered = missing.filter((date) => date >= oldest);
  if (!covered.length) return;
  const reconstructed = reconstructMemberCounts(current, covered, events);
  const added = await store.addReconstructedMemberSnapshots(reconstructed, anchor.toISOString());
  console.info(`Member log backfill saved ${added} estimated closing totals from ${oldest}; ${pages} log pages, ${unknown} unclassified messages.`);
}
