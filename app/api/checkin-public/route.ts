import { defaultConfig, localDateAt } from "@/lib/checkin/core";
import { publicCheckinStatus } from "@/lib/checkin/public-status";
import { checkinStore } from "@/lib/store";
import { statsSummaryRange } from "@/lib/stats/core";
import { statsDashboardSnapshot } from "@/lib/stats/dashboard-snapshot";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const store = checkinStore();
    const config = await store.readConfig({ fresh: true });
    const now = new Date();
    const eventId = config.eventId ?? config.lastEventId;
    const records = eventId ? await store.readCheckins(eventId) : [];
    const status = publicCheckinStatus(config, records, now);
    const statsTimeZone = defaultConfig(process.env).timeZone;
    const today = localDateAt(now, statsTimeZone);
    let messages: { today: number; sinceStart: number; available: boolean } = { today: 0, sinceStart: 0, available: false };
    try {
      const { rows, history, progress, plan } = await statsDashboardSnapshot();
      const start = config.startDate && config.startDate <= today ? config.startDate : today;
      const selected = (items: typeof rows) => items.filter((row) => row.channelId === config.channelId);
      const summary = statsSummaryRange(selected(rows), start, today, { history: selected(history), progress, plan });
      messages = { today: summary.daily.at(-1)?.messages ?? 0, sinceStart: config.startDate ? summary.messages : 0, available: true };
    } catch (error) {
      console.error("Could not load public check-in channel message count.", error);
    }
    return Response.json({ ...status, messages }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load public check-in status.", error);
    return Response.json({ error: "Check-in status is unavailable. Please try again." }, { status: 503 });
  }
}
