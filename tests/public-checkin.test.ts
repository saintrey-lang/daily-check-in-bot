import { describe, expect, it } from "vitest";
import { defaultConfig, startEvent, type CheckinRecord } from "../lib/checkin/core";
import { publicCheckinStatus } from "../lib/checkin/public-status";

const config = startEvent(defaultConfig({ CHECKIN_GOOGLE_SHEET_ID: "abcdefghijklmnopqrstuvwxyz" }), new Date("2026-12-03T02:00:00Z"));
function record(id: string, day: number, milestone: number | null): CheckinRecord {
  return { eventId: config.eventId!, day, date: `2026-12-${String(day + 2).padStart(2, "0")}`,
    checkedInAt: `2026-12-${String(day + 2).padStart(2, "0")}T02:00:00Z`,
    discordId: id, username: `player${id}`, displayName: `Player ${id}`, code: "PRIVATE-CODE",
    streak: milestone ?? day, milestone, messageId: `message${id}`, channelId: config.channelId };
}

describe("public check-in status", () => {
  it("shows the active day and groups milestone winners once per player without disclosing codes", () => {
    const status = publicCheckinStatus(config, [record("1", 4, 4), record("1", 4, 4), record("2", 4, 4), record("3", 7, 7)],
      new Date("2026-12-06T03:00:00Z"));
    expect(status.phase).toBe("live");
    expect(status.currentDay).toBe(4);
    expect(status.todayCheckins).toBe(3);
    expect(status.milestones.map((item) => item.players.length)).toEqual([2, 1, 0]);
    expect(status.milestones[0].players.map((player) => player.name)).toEqual(["Player 1", "Player 2"]);
    expect(JSON.stringify(status)).not.toContain("PRIVATE-CODE");
    expect(JSON.stringify(status)).not.toContain(config.codes[0]);
    expect(JSON.stringify(status)).not.toContain(config.sheetId);
  });

  it("shows the next event as scheduled before Day 1", () => {
    const later = { ...config, startedAt: "2026-12-10T02:00:00Z", startDate: "2026-12-10" };
    const status = publicCheckinStatus(later, [], new Date("2026-12-09T02:00:00Z"));
    expect(status.phase).toBe("scheduled");
    expect(status.currentDay).toBeNull();
  });
});
