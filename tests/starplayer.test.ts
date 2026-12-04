import { describe, expect, it, vi } from "vitest";
import { submissionMenu, submissionModal } from "../checkin-worker/starplayer";
import { STARPLAYER_CATEGORIES, STARPLAYER_ROLE_ID, starplayerSummary, todayInManila, validateSubmission, validateTaskDate, validateTaskTitle, type StarplayerForumPost, type StarplayerSubmission } from "../lib/starplayer/core";
import { StarplayerSheetsStore, SUBMISSION_HEADERS, FORUM_HEADERS, MEMBER_HEADERS } from "../lib/starplayer/sheets";
import { forumPost, listForumThreads } from "../checkin-worker/starplayer-forum";
import { listStarplayerMembers } from "../checkin-worker/starplayer-members";
import type { ForumChannel, ThreadChannel } from "discord.js";

process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "test@example.iam.gserviceaccount.com";
process.env.GOOGLE_PRIVATE_KEY = "test-private-key";

function submission(id: string, userId: string, category: StarplayerSubmission["category"]): StarplayerSubmission {
  return {
    id, submittedAt: `2026-09-24T12:00:${id.padStart(2, "0")}Z`, taskDate: "2026-09-18", taskTitle: "My task", userId,
    username: `user-${userId}`, displayName: `Player ${userId}`, category,
    link: "https://example.com/post", attachmentName: "", messageUrl: "https://discord.com/channels/1/2/3",
    messageId: "3", channelId: "2", guildId: "1",
  };
}

describe("Starplayer submissions", () => {
  it("offers four categories, a required title, a default Manila task date, and optional link and file fields", () => {
    const select = submissionMenu().toJSON().components[0];
    expect(select.options?.map((option) => option.label)).toEqual(STARPLAYER_CATEGORIES.map((category) => category.label));
    const modal = submissionModal("strategy-tips").toJSON();
    expect(modal.components).toMatchObject([
      { label: "Task Title", component: { required: true, max_length: 150 } },
      { label: "Task Date (YYYY-MM-DD)", component: { required: true, value: todayInManila() } },
      { component: { required: false } },
      { component: { type: 19, required: false, min_values: 0, max_values: 1 } },
    ]);
  });

  it("requires a concise task title", () => {
    expect(validateTaskTitle("  My strategy guide  ")).toBe("My strategy guide");
    expect(() => validateTaskTitle(" ")).toThrow("Enter a task title");
    expect(() => validateTaskTitle("a".repeat(151))).toThrow("150 characters");
  });

  it("accepts last week's task date but rejects invalid or future dates in Manila", () => {
    const now = new Date("2026-09-25T00:00:00Z");
    expect(validateTaskDate("2026-09-18", now)).toBe("2026-09-18");
    expect(todayInManila(now)).toBe("2026-09-25");
    expect(() => validateTaskDate("2026-02-30", now)).toThrow("YYYY-MM-DD");
    expect(() => validateTaskDate("2026-09-26", now)).toThrow("future");
  });

  it("accepts either a link or an attachment and rejects an empty task", () => {
    expect(validateSubmission("  https://example.com/post  ", "")).toBe("https://example.com/post");
    expect(validateSubmission("", "screenshot.png")).toBe("");
    expect(() => validateSubmission("", "")).toThrow("link or attach");
    expect(() => validateSubmission("javascript:alert(1)", "x.png")).toThrow("https://");
  });

  it("counts every submission per player and category while keeping distinct category totals", () => {
    const summary = starplayerSummary([
      submission("1", "one", "strategy-tips"),
      submission("2", "one", "strategy-tips"),
      submission("6", "one", "strategy-tips"),
      submission("3", "one", "engagement"),
      submission("4", "two", "version-discussion"),
      submission("5", "two", "others"),
    ]);
    expect(summary.totalSubmissions).toBe(6);
    expect(summary.uniquePlayers).toBe(2);
    expect(summary.completedTasks).toBe(4);
    expect(summary.categories.map((category) => [category.submissions, category.players])).toEqual([[3, 1], [1, 1], [1, 1], [1, 1]]);
    expect(summary.players.find((player) => player.userId === "one")?.categories).toEqual(["strategy-tips", "engagement"]);
    expect(summary.players.find((player) => player.userId === "one")?.categoryCounts).toEqual({
      "strategy-tips": 3, engagement: 1, "version-discussion": 0, others: 0,
    });
  });

  it("records readable rows in the separate Starplayer Sheet and ignores duplicate interaction IDs", async () => {
    const store = new StarplayerSheetsStore("a".repeat(24));
    const rows: unknown[][] = [];
    const append = vi.fn(async (_range: string, newRows: unknown[][]) => { rows.push(...newRows); });
    Object.assign(store, { values: vi.fn(async () => rows.map((row) => [row[0]])), append });
    const entry = submission("1", "one", "strategy-tips");
    expect(await store.appendSubmission(entry)).toBe(true);
    expect(await store.appendSubmission(entry)).toBe(false);
    expect(append).toHaveBeenCalledTimes(1);
    expect(rows[0][5]).toBe("Strategy & Tips");
    expect(rows[0][8]).toBe(entry.messageUrl);
    expect(rows[0][12]).toBe("2026-09-18");
    expect(rows[0][13]).toBe("My task");
    expect(SUBMISSION_HEADERS).toHaveLength(14);
  });

  it("keeps other tabs and existing Starplayer data intact during setup", async () => {
    const store = new StarplayerSheetsStore("a".repeat(24));
    const request = vi.fn(async (_path: string, _method: string) => ({ sheets: [
      { properties: { title: "Existing tasks" } },
      { properties: { title: "StarplayerSubmissions" } },
      { properties: { title: "StarplayerConfig" } },
      { properties: { title: "StarplayerForumPosts" } },
      { properties: { title: "StarplayerMembers" } },
    ] }));
    Object.assign(store, {
      request,
      values: vi.fn(async (range: string) => range.startsWith("StarplayerSubmissions") ? [SUBMISSION_HEADERS] : range.startsWith("StarplayerForumPosts") ? [FORUM_HEADERS] : range.startsWith("StarplayerMembers") ? [MEMBER_HEADERS] : [["Key", "Value"]]),
    });
    await store.setup();
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][1]).toBe("GET");
  });

  it("adds the title header to an existing 13-column Sheet without changing historical rows", async () => {
    const store = new StarplayerSheetsStore("a".repeat(24));
    const put = vi.fn(async () => {});
    Object.assign(store, {
      request: vi.fn(async () => ({ sheets: [
        { properties: { title: "StarplayerSubmissions" } }, { properties: { title: "StarplayerConfig" } }, { properties: { title: "StarplayerForumPosts" } }, { properties: { title: "StarplayerMembers" } },
      ] })),
      values: vi.fn(async (range: string) => range.startsWith("StarplayerSubmissions")
        ? [SUBMISSION_HEADERS.slice(0, -1)] : range.startsWith("StarplayerForumPosts") ? [FORUM_HEADERS] : range.startsWith("StarplayerMembers") ? [MEMBER_HEADERS] : [["Key", "Value"]]),
      put,
    });
    await store.setup();
    expect(put).toHaveBeenCalledExactlyOnceWith("StarplayerSubmissions!N1:N1", [["Task Title"]]);
  });

  it("upgrades an older 12-column Sheet in place", async () => {
    const store = new StarplayerSheetsStore("a".repeat(24));
    const put = vi.fn(async () => {});
    Object.assign(store, {
      request: vi.fn(async () => ({ sheets: [
        { properties: { title: "StarplayerSubmissions" } }, { properties: { title: "StarplayerConfig" } }, { properties: { title: "StarplayerForumPosts" } }, { properties: { title: "StarplayerMembers" } },
      ] })),
      values: vi.fn(async (range: string) => range.startsWith("StarplayerSubmissions")
        ? [SUBMISSION_HEADERS.slice(0, -2)] : range.startsWith("StarplayerForumPosts") ? [FORUM_HEADERS] : range.startsWith("StarplayerMembers") ? [MEMBER_HEADERS] : [["Key", "Value"]]),
      put,
    });
    await store.setup();
    expect(put).toHaveBeenCalledExactlyOnceWith("StarplayerSubmissions!M1:N1", [["Task Date", "Task Title"]]);
  });

  it("replaces the complete forum snapshot, clearing removed posts and preserving attachments", async () => {
    const store = new StarplayerSheetsStore("a".repeat(24));
    const post: StarplayerForumPost = { id: "10", title: "Guide", authorId: "2", authorName: "Saint",
      createdAt: "2026-12-01T00:00:00.000Z", content: "Content", tags: ["Guide"], replyCount: 3,
      url: "https://discord.com/channels/1/10", attachments: [{ name: "pic.png", url: "https://cdn.discordapp.com/a.png", image: true }] };
    const put = vi.fn(async () => {});
    Object.assign(store, { values: vi.fn(async () => [["old"], ["older"]]), put });
    await store.replaceForumPosts([post]);
    expect(put).toHaveBeenCalledWith("StarplayerForumPosts!A2:J3", expect.arrayContaining([
      expect.arrayContaining([post.id, post.title]), Array(10).fill(""),
    ]));
    expect(put).toHaveBeenCalledWith("StarplayerConfig!A3:B3", [["forumSyncedAt", expect.any(String)]]);
  });

  it("pages through all Discord members and keeps only SP role holders with their avatars", async () => {
    const page = Array.from({ length: 1000 }, (_, index) => ({ user: { id: String(index + 1000), username: `user${index}`, avatar: null }, roles: [] as string[] }));
    page[3].roles = [STARPLAYER_ROLE_ID];
    const last = [{ user: { id: "2000", username: "featured", global_name: "Featured", avatar: "a_icon" }, nick: "Player One", roles: [STARPLAYER_ROLE_ID] }];
    const fetchPage = vi.fn(async (after?: string) => after ? last : page);
    const members = await listStarplayerMembers(fetchPage, "1293483684888055840");
    expect(fetchPage).toHaveBeenNthCalledWith(2, "1999");
    expect(members).toHaveLength(2);
    expect(members[0].avatarUrl).toMatch(/^https:\/\/cdn\.discordapp\.com\/embed\/avatars\/\d\.png$/);
    expect(members[1]).toMatchObject({ userId: "2000", displayName: "Player One", avatarUrl: "https://cdn.discordapp.com/avatars/2000/a_icon.gif?size=128" });
  });

  it("replaces SP roster rows so removed role holders disappear from the site", async () => {
    const store = new StarplayerSheetsStore("a".repeat(24));
    const put = vi.fn(async () => {});
    Object.assign(store, { values: vi.fn(async () => [["old", "Old", "Old", "avatar"], ["older"]]), put });
    await store.replaceRoleMembers([{ userId: "123", username: "saint", displayName: "Saint", avatarUrl: "https://cdn.discordapp.com/embed/avatars/0.png" }]);
    expect(put).toHaveBeenCalledWith("StarplayerMembers!A2:D3", [
      ["123", "saint", "Saint", "https://cdn.discordapp.com/embed/avatars/0.png"], Array(4).fill(""),
    ]);
    expect(put).toHaveBeenCalledWith("StarplayerConfig!A4:B4", [["roleSyncedAt", expect.any(String)]]);
  });

  it("lists active and every archived forum page without dropping duplicate threads", async () => {
    const thread = (id: string, time: number) => ({ id, archiveTimestamp: time }) as ThreadChannel;
    const archived = vi.fn().mockResolvedValueOnce({ threads: new Map([["1", thread("1", 300)]]), hasMore: true })
      .mockResolvedValueOnce({ threads: new Map([["2", thread("2", 200)]]), hasMore: false });
    const forum = { threads: { fetchActive: vi.fn(async () => ({ threads: new Map([["1", thread("1", 300)]]) })), fetchArchived: archived } } as unknown as ForumChannel;
    expect((await listForumThreads(forum)).map((value) => value.id)).toEqual(["1", "2"]);
    expect(archived).toHaveBeenNthCalledWith(2, { type: "public", limit: 100, before: new Date(300) });
  });

  it("keeps forum artwork but omits unrelated link preview icons", async () => {
    const thread = {
      id: "10", name: "Guide", ownerId: "2", createdAt: new Date("2026-12-01T00:00:00Z"),
      messageCount: 4, appliedTags: ["tag"],
      fetchStarterMessage: vi.fn(async () => ({ author: { id: "2", username: "Saint" }, member: null,
        content: "Post text", attachments: { map: () => [] }, embeds: [{
          image: { proxyURL: "https://images-ext-1.discordapp.net/art.jpg" },
          thumbnail: { proxyURL: "https://images-ext-1.discordapp.net/app-icon.jpg" },
        }],
      })),
    } as unknown as ThreadChannel;
    const forum = { availableTags: [{ id: "tag", name: "Strategy" }] } as ForumChannel;
    const post = await forumPost(thread, forum, "1");
    expect(post.attachments).toEqual([{ name: "Post image", url: "https://images-ext-1.discordapp.net/art.jpg", image: true }]);
    expect(post.tags).toEqual(["Strategy"]);
    expect(post.replyCount).toBe(3);
  });
});
