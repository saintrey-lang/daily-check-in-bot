import { shiftDate, statsSummaryRange, validStatsDate, type HistoryPlan, type HistoryProgress, type StatDelta } from "../stats/core";

export type MemberSnapshot = { date: string; members: number; observedAt: string; final: boolean; source?: "worker" | "historical" | "reconstructed" };
export type CommunityMetric = {
  current: number | null; lastWeek: number | null; target: number | null;
  remaining: number | null; difference: number | null; changePercent: number | null;
};
export type CommunityReport = {
  kind: "midweek" | "weekly"; start: string; end: string; lastWeekStart: string; lastWeekEnd: string;
  members: CommunityMetric; engagement: CommunityMetric;
  memberObservedAt: string | null; lastMemberObservedAt: string | null;
  memberSource: MemberSnapshot["source"] | null; lastMemberSource: MemberSnapshot["source"] | null;
  engagementTracked: boolean;
};

/** Accept only completed reporting dates. A past report can supply counts the worker did not record. */
export function parseHistoricalMembers(input: string, today: string): Array<{ date: string; members: number }> {
  if (typeof input !== "string" || input.length > 12_000 || !validStatsDate(today)) throw new Error("Enter dated member totals.");
  const lines = input.trim().split(/\r?\n/).filter((line) => line.trim());
  if (!lines.length || lines.length > 104) throw new Error("Enter 1–104 dated member totals.");
  const seen = new Set<string>();
  return lines.map((line, index) => {
    const match = line.match(/^\s*(\d{4}-\d{2}-\d{2})\s*[,;\t]\s*([\d,]+)\s*$/);
    const date = match?.[1] ?? "";
    const members = Number(match?.[2].replaceAll(",", ""));
    const weekday = validStatsDate(date) ? new Date(`${date}T00:00:00Z`).getUTCDay() : -1;
    if (!match || date >= today || (weekday !== 0 && weekday !== 3) ||
        !Number.isSafeInteger(members) || members < 1 || seen.has(date)) {
      throw new Error(`Line ${index + 1}: use a past Wednesday or Sunday and a positive member count (YYYY-MM-DD, count), once per date.`);
    }
    seen.add(date);
    return { date, members };
  });
}

function mondayAt(date: string): string {
  if (!validStatsDate(date)) throw new Error("Choose a valid report date.");
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return shiftDate(date, -((weekday + 6) % 7));
}

export function latestReportMonday(today: string, kind: CommunityReport["kind"], offset = 0): string {
  if (!Number.isInteger(offset) || offset < 0 || offset > 156) throw new Error("Choose a valid report week.");
  const monday = mondayAt(today);
  const isCompletedMidweek = today >= shiftDate(monday, 3);
  const latest = kind === "midweek" && isCompletedMidweek ? monday : shiftDate(monday, -7);
  return shiftDate(latest, -7 * offset);
}

function metric(current: number | null, lastWeek: number | null, growth: number): CommunityMetric {
  const target = lastWeek === null ? null : Math.round(lastWeek * (1 + growth));
  return {
    current, lastWeek, target,
    remaining: target === null || current === null ? null : Math.max(0, target - current),
    difference: lastWeek === null || current === null ? null : current - lastWeek,
    changePercent: lastWeek && current !== null ? ((current - lastWeek) / lastWeek) * 100 : null,
  };
}

export function communityReport(input: {
  kind: CommunityReport["kind"]; today: string; offset?: number;
  rows: StatDelta[]; history: StatDelta[]; progress: HistoryProgress[]; plan: HistoryPlan | null;
  snapshots: MemberSnapshot[];
}): CommunityReport {
  const { kind, rows, history, progress, plan, snapshots } = input;
  const start = latestReportMonday(input.today, kind, input.offset);
  const end = shiftDate(start, kind === "midweek" ? 2 : 6);
  const lastWeekStart = shiftDate(start, -7);
  const lastWeekEnd = shiftDate(start, -1);
  const currentMember = snapshots.find((item) => item.date === end && item.final);
  const lastMember = snapshots.find((item) => item.date === lastWeekEnd && item.final);
  // Only count history when its channel/day has actually been imported.
  const covered = new Map(progress.map((item) => [item.channelId, item.coveredAfter]));
  const tracked = (from: string, to: string) => rows.some((row) => row.date >= from && row.date <= to) ||
    history.some((row) => row.date >= from && row.date <= to && !!plan && row.date >= plan.from &&
      row.date < plan.until && !!covered.get(row.channelId) && row.date > covered.get(row.channelId)!);
  const currentMessages = tracked(start, end) ? statsSummaryRange(rows, start, end, { history, progress, plan }).messages : null;
  const lastMessages = tracked(lastWeekStart, lastWeekEnd) ?
    statsSummaryRange(rows, lastWeekStart, lastWeekEnd, { history, progress, plan }).messages : null;
  return {
    kind, start, end, lastWeekStart, lastWeekEnd,
    members: metric(currentMember?.members ?? null, lastMember?.members ?? null, 0.01),
    engagement: metric(currentMessages, lastMessages, 0.03),
    memberObservedAt: currentMember?.observedAt ?? null,
    lastMemberObservedAt: lastMember?.observedAt ?? null,
    memberSource: currentMember?.source ?? (currentMember ? "worker" : null),
    lastMemberSource: lastMember?.source ?? (lastMember ? "worker" : null),
    engagementTracked: currentMessages !== null && lastMessages !== null,
  };
}
