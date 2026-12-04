import { EVENT_DAYS, MILESTONES, windowAt, type CheckinConfig, type CheckinRecord } from "./core";

export function publicCheckinStatus(config: CheckinConfig, records: CheckinRecord[], now: Date) {
  const window = windowAt(now, config);
  const scheduled = !!config.eventId && !!config.startedAt && Date.parse(config.startedAt) > now.getTime();
  const phase = scheduled ? "scheduled" : window ? "live" : config.endedAt ? "ended" :
    config.startedAt ? "complete" : "not-started";
  const milestones = MILESTONES.map((day) => {
    const seen = new Set<string>();
    const players = records.filter((record) => record.milestone === day)
      .sort((a, b) => a.checkedInAt.localeCompare(b.checkedInAt))
      .flatMap((record) => {
        if (seen.has(record.discordId)) return [];
        seen.add(record.discordId);
        return [{ id: record.discordId, name: record.displayName || record.username, date: record.date }];
      });
    return { day, players };
  });
  return {
    phase, currentDay: window?.day ?? null, totalDays: EVENT_DAYS,
    startDate: config.startDate, date: window?.date ?? null, timeZone: config.timeZone,
    resetTime: config.resetTime, channelId: config.channelId, guildId: config.guildId,
    todayCheckins: window ? records.filter((record) => record.day === window.day).length : 0,
    totalCheckins: records.length,
    uniquePlayers: new Set(records.map((record) => record.discordId)).size,
    milestones,
  };
}
