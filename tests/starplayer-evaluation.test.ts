import { describe, expect, it } from "vitest";
import { evaluateStarplayers, validEvaluationMonth, validManualTaskCredits, type ManualTaskCredit, type MonthlyVerification, type SubmissionReview } from "../lib/starplayer/evaluation";
import type { StarplayerSubmission } from "../lib/starplayer/core";

const userId = "123456789012345678";
function entry(id: string, category: StarplayerSubmission["category"], taskDate: string, title = `Task ${id}`): StarplayerSubmission {
  return { id, submittedAt: `${taskDate}T12:00:00Z`, taskDate, taskTitle: title, userId, username: "player", displayName: "Player",
    category, link: `https://example.com/${id}`, attachmentName: "", messageUrl: "", messageId: id, channelId: "", guildId: "" };
}
function approved(entries: StarplayerSubmission[]): SubmissionReview[] {
  return entries.map((item) => ({ submissionId: item.id, status: "approved", note: "", reviewedAt: "2026-12-01T00:00:00Z" }));
}
function verified(additionalValidPosts: number, timely = false, manualTasks: ManualTaskCredit[] = []): MonthlyVerification {
  return { month: "2026-11", userId, additionalValidPosts, manualTasks, events: 2, responsive: true, timely, notes: "Checked", updatedAt: "2026-12-01T00:00:00Z" };
}
function tasksPerWeek(count: number): StarplayerSubmission[] {
  return [2, 9, 16, 23].flatMap((monday, week) => Array.from({ length: count }, (_, offset) =>
    entry(`w${week}-${offset}`, "strategy-tips", `2026-11-${String(monday + offset).padStart(2, "0")}`)));
}

describe("Starplayer monthly evaluation", () => {
  it("counts approved Engagement and Others as posts, not tasks, and deduplicates evidence", () => {
    const entries = [entry("a", "strategy-tips", "2026-11-02", "Patch Guide"),
      entry("b", "version-discussion", "2026-11-02", " patch  guide "),
      entry("c", "engagement", "2026-11-03"), entry("d", "others", "2026-11-04"),
      entry("e", "engagement", "2026-11-05"), entry("f", "strategy-tips", "2026-11-06")];
    entries[4].link = entries[2].link;
    const reviews = [...approved(entries.slice(0, 5)), { submissionId: "f", status: "rejected" as const, note: "Duplicate", reviewedAt: "" }];
    const result = evaluateStarplayers("2026-11", entries, reviews, [verified(148)], [])[0];
    expect(result.approvedTasks).toBe(1);
    expect(result.approvedPostEntries).toBe(2);
    expect(result.validPosts).toBe(150);
    expect(result.rejected).toBe(1);
    expect(result.tier).toBeNull();
  });

  it("uses Planet's weekly OR monthly condition, and Star's weekly AND monthly condition", () => {
    const eight = Array.from({ length: 8 }, (_, index) => entry(`task-${index}`, "strategy-tips", `2026-11-${String(index + 2).padStart(2, "0")}`));
    const planet = evaluateStarplayers("2026-11", eight, approved(eight), [verified(150)], [])[0];
    expect(planet.tier).toBe("Planet");
    const twelve = Array.from({ length: 12 }, (_, index) => entry(`star-${index}`, "strategy-tips", `2026-11-${String(index + 2).padStart(2, "0")}`));
    const missingWeek = evaluateStarplayers("2026-11", twelve, approved(twelve), [verified(230)], [])[0];
    expect(missingWeek.tier).toBe("Planet");
    expect(missingWeek.missing.some((gap) => gap.includes("weeks below"))).toBe(true);
    const balanced = tasksPerWeek(3);
    expect(evaluateStarplayers("2026-11", balanced, approved(balanced), [verified(230)], [])[0].tier).toBe("Star");
  });

  it("credits staff-reviewed tasks to the right weeks without turning comments into official tasks", () => {
    const entries = tasksPerWeek(2);
    const credits = [2, 9, 16, 23].map((day) => ({ taskDate: `2026-11-${String(day).padStart(2, "0")}`, count: 1, note: "Verified by staff" }));
    const result = evaluateStarplayers("2026-11", entries, approved(entries), [verified(230, false, credits)], [])[0];
    expect(result).toMatchObject({ approvedTasks: 12, approvedSubmissionTasks: 8, manualTaskCredits: 4, validPosts: 230, tier: "Star" });
    expect(result.weeks.map((week) => week.tasks)).toEqual([3, 3, 3, 3]);
    const commentsOnly = evaluateStarplayers("2026-11", entries, approved(entries), [verified(230)], [])[0];
    expect(commentsOnly.approvedTasks).toBe(8);
    expect(commentsOnly.tier).toBe("Planet");
  });

  it("rejects task credits outside the evaluation month or after today", () => {
    expect(validManualTaskCredits([{ taskDate: "2026-11-03", count: 2, note: "Staff submission" }], "2026-11", "2026-12-01")).toBe(true);
    expect(validManualTaskCredits([{ taskDate: "2026-11-31", count: 1, note: "" }], "2026-11", "2026-12-01")).toBe(false);
    expect(validManualTaskCredits([{ taskDate: "2026-12-01", count: 1, note: "" }], "2026-11", "2026-12-01")).toBe(false);
    expect(validManualTaskCredits([{ taskDate: "2026-11-03", count: 1.5, note: "" }], "2026-11", "2026-12-01")).toBe(false);
  });

  it("requires verified responsiveness, events and timely promotion for Dark Star", () => {
    const entries = tasksPerWeek(5);
    const reviews = approved(entries);
    const untimely = evaluateStarplayers("2026-11", entries, reviews, [verified(350)], [])[0];
    expect(untimely.tier).toBe("Star");
    expect(untimely.missing).toContain("Confirm timely completion and topic promotion");
    expect(evaluateStarplayers("2026-11", entries, reviews, [verified(350, true)], [])[0].tier).toBe("Dark Star");
    expect(evaluateStarplayers("2026-11", entries, reviews, [{ ...verified(350, true), events: 1 }], [])[0].tier).toBeNull();
  });

  it("keeps pending entries out of rewards and includes role members with no submission", () => {
    const pending = entry("pending", "engagement", "2026-11-03");
    const players = evaluateStarplayers("2026-11", [pending], [], [], [
      { userId: "999999999999999999", username: "new", displayName: "New SP", avatarUrl: "" },
    ]);
    expect(players.find((player) => player.userId === userId)).toMatchObject({ pending: 1, validPosts: 0, approvedTasks: 0 });
    expect(players.find((player) => player.displayName === "New SP")?.hasSpRole).toBe(true);
    expect(validEvaluationMonth("2026-13")).toBe(false);
  });
});
