import { describe, expect, it } from "vitest";
import { communityReport, latestReportMonday, parseHistoricalMembers, type MemberSnapshot } from "../lib/community/core";
import { type StatDelta } from "../lib/stats/core";

const row = (date: string, messages: number, isBot = false): StatDelta => ({
  id: `${date}-${isBot}`, date, messages, isBot,
  userId: isBot ? "bot" : "member", displayName: isBot ? "Bot" : "Player",
  channelId: "general", channelName: "general", voiceSeconds: 0,
  recordedAt: `${date}T20:00:00Z`,
});
const snapshot = (date: string, members: number): MemberSnapshot => ({
  date, members, observedAt: `${date}T17:00:00Z`, final: true,
});
const base = {
  today: "2026-11-26", rows: [row("2026-11-18", 1800), row("2026-11-18", 134, true),
    row("2026-11-25", 1050), row("2026-11-25", 71, true)],
  history: [] as StatDelta[], progress: [], plan: null,
  snapshots: [snapshot("2026-11-22", 20987), snapshot("2026-11-25", 20803)],
};

describe("community weekly reports", () => {
  it("accepts only distinct past Wednesday and Sunday historical totals", () => {
    expect(parseHistoricalMembers("2026-11-22, 20,987\n2026-11-25\t20,803", "2026-12-01"))
      .toEqual([{ date: "2026-11-22", members: 20987 }, { date: "2026-11-25", members: 20803 }]);
    expect(() => parseHistoricalMembers("2026-11-23, 20987", "2026-12-01")).toThrow("Line 1");
    expect(() => parseHistoricalMembers("2026-11-22, 20987\n2026-11-22, 20987", "2026-12-01")).toThrow("Line 2");
    expect(() => parseHistoricalMembers("2026-12-02, 20987", "2026-12-01")).toThrow("Line 1");
  });
  it("uses the previous full week as the midweek baseline and includes bot messages", () => {
    const report = communityReport({ ...base, kind: "midweek" });
    expect(report).toMatchObject({
      start: "2026-11-23", end: "2026-11-25", lastWeekStart: "2026-11-16", lastWeekEnd: "2026-11-22",
      members: { current: 20803, lastWeek: 20987, target: 21197, remaining: 394 },
      engagement: { current: 1121, lastWeek: 1934, target: 1992, remaining: 871 },
    });
  });

  it("locks midweek after Wednesday and whole-week after Sunday in the supplied local date", () => {
    expect(latestReportMonday("2026-11-25", "midweek")).toBe("2026-11-16");
    expect(latestReportMonday("2026-11-26", "midweek")).toBe("2026-11-23");
    expect(latestReportMonday("2026-11-29", "weekly")).toBe("2026-11-16");
    expect(latestReportMonday("2026-11-30", "weekly")).toBe("2026-11-23");
    expect(latestReportMonday("2026-11-30", "weekly", 1)).toBe("2026-11-16");
    expect(latestReportMonday("2026-11-30", "weekly", 113)).toBe("2024-09-23");
  });

  it("does not infer historical member totals or count unimported history", () => {
    const report = communityReport({
      ...base, kind: "weekly", today: "2026-11-30", snapshots: [], rows: [],
      history: [row("2026-11-25", 100)],
    });
    expect(report.members).toMatchObject({ current: null, lastWeek: null, target: null });
    expect(report.engagement.current).toBeNull();
    expect(report.engagementTracked).toBe(false);
  });
});
