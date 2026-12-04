import { localDateAt, resetTimeForDate, windowAt } from "@/lib/checkin/core";
import { checkinStore } from "@/lib/store";
import { requireAdmin } from "@/lib/admin/auth";

export async function GET(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const store = checkinStore();
    const config = await store.readConfig({ fresh: true });
    const now = new Date();
    const window = windowAt(now, config);
    const localDate = localDateAt(now, config.timeZone);
    const prompt = window && config.eventId ? await store.getPrompt(config.eventId, window.day) : null;
    const historyEventId = config.eventId ?? (config.endedAt ? config.lastEventId : null);
    const records = historyEventId ? await store.readCheckins(historyEventId) : [];
    const today = window ? records.filter((record) => record.day === window.day).length : 0;
    return Response.json({ config, window, prompt, today, total: records.length,
      resetTimeToday: resetTimeForDate(localDate, config),
      pendingTimeChangeDate: config.resetSchedule.find((change) => change.date > localDate)?.date ?? null,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load check-in status.", error);
    return Response.json({ error: error instanceof Error ? error.message : "Could not load check-in status." }, { status: 503 });
  }
}
