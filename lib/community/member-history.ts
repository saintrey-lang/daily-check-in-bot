import { shiftDate, validStatsDate } from "../stats/core";

export type MemberLogEvent = { date: string; kind: "join" | "leave" };

/** Backwards from a live total: undo joins and restore departures after each reporting date. */
export function reconstructMemberCounts(current: number, dates: string[], events: MemberLogEvent[]): Array<{ date: string; members: number }> {
  if (!Number.isSafeInteger(current) || current < 0) throw new Error("Invalid current member count.");
  const orderedDates = [...new Set(dates)].sort().reverse();
  const orderedEvents = [...events].sort((a, b) => b.date.localeCompare(a.date));
  let count = current;
  let index = 0;
  return orderedDates.map((date) => {
    if (!validStatsDate(date)) throw new Error("Invalid reporting date.");
    while (index < orderedEvents.length && orderedEvents[index].date > date) {
      count += orderedEvents[index].kind === "leave" ? 1 : -1;
      index++;
    }
    if (count < 0) throw new Error("Member log reconstruction produced a negative count.");
    return { date, members: count };
  });
}

export function reportingDates(from: string, today: string): string[] {
  if (!validStatsDate(from) || !validStatsDate(today) || from > today) return [];
  const result: string[] = [];
  for (let date = from; date < today; date = shiftDate(date, 1)) {
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    if (weekday === 0 || weekday === 3) result.push(date);
  }
  return result;
}
