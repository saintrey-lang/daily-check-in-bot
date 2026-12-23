import { Client, Events, type TextChannel } from "discord.js";
import { tournamentCountdownCaption } from "../arcade/lib/tournament-countdown-caption";
import { COUNTDOWN_CHANNEL_ID, type TournamentCountdown } from "../lib/tournament-countdowns/core";
import { TournamentCountdownStore } from "../lib/tournament-countdowns/store";

// Discord messages are static. Edit only the short caption, leaving the banner
// attachment and localized Discord timestamps untouched.
export function attachTournamentCountdowns(client: Client, guildId: string): void {
  let store: TournamentCountdownStore | null = null;
  let schedules: TournamentCountdown[] = [];
  let lastRead = 0;
  let busy = false;
  let lastError = 0;
  const sent = new Map<string, string>();
  const blocked = new Set<string>();

  async function tick(): Promise<void> {
    if (!client.isReady() || busy) return;
    busy = true;
    try {
      const now = Date.now();
      if (!lastRead || now - lastRead >= 30_000) {
        store ??= new TournamentCountdownStore();
        schedules = await store.read();
        lastRead = Date.now();
      }
      const active = schedules.filter((item) => item.enabled && item.messageId &&
        item.revision && item.publishedRevision === item.revision);
      if (!active.length) return;
      const channel = await client.channels.fetch(COUNTDOWN_CHANNEL_ID);
      if (!channel?.isTextBased() || !("guildId" in channel) || channel.guildId !== guildId || !("messages" in channel)) {
        throw new Error("Countdown channel is not a text channel in the configured server.");
      }
      const messages = (channel as TextChannel).messages;
      for (const item of active) {
        const key = `${item.messageId}:${item.revision}`;
        if (blocked.has(key)) continue;
        const content = tournamentCountdownCaption(item, now);
        if (sent.get(key) === content) continue;
        try {
          await messages.edit(item.messageId, { content, allowedMentions: { parse: [] } });
          sent.set(key, content);
        } catch (error) {
          const code = (error as { code?: number })?.code;
          if (code === 50005 || code === 50013) blocked.add(key);
          throw error;
        }
      }
    } catch (error) {
      if (Date.now() - lastError > 60_000) {
        console.error("Could not refresh tournament countdown captions; will retry.", error);
        lastError = Date.now();
      }
    } finally { busy = false; }
  }

  client.once(Events.ClientReady, () => {
    void tick();
    setInterval(() => void tick(), 15_000);
  });
}
