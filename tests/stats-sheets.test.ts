import { describe, expect, it, vi } from "vitest";
import { StatsSheetsStore } from "../lib/stats/sheets";

process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL = "test@example.iam.gserviceaccount.com";
process.env.GOOGLE_PRIVATE_KEY = "test-private-key";

describe("statistics dashboard Sheet read", () => {
  it("updates a dated member count, finalizes it, and never overwrites the closed day", async () => {
    const store = new StatsSheetsStore("test-spreadsheet");
    const saved: unknown[][] = [["2026-11-24", 20000, "2026-11-24T16:00:00Z", "TRUE"],
      ["2026-11-25", 20100, "2026-11-25T14:00:00Z", "FALSE"]];
    const request = vi.fn(async (path: string, method: string, data?: { values: unknown[][] }) => {
      if (method === "GET") return { values: saved };
      if (method === "PUT" && data) {
        const match = decodeURIComponent(path).match(/!A(\d+):E\d+/);
        if (match) saved[Number(match[1]) - 2] = data.values[0];
      }
      return {};
    });
    Object.assign(store, { request });
    await store.saveMemberSnapshot({ date: "2026-11-25", members: 20120, observedAt: "2026-11-25T16:00:00Z", final: false });
    await store.saveMemberSnapshot({ date: "2026-11-25", members: 20130, observedAt: "2026-11-26T00:01:00Z", final: true });
    await store.saveMemberSnapshot({ date: "2026-11-25", members: 20140, observedAt: "2026-11-26T01:01:00Z", final: false });
    expect(request.mock.calls.filter((call) => call[1] === "PUT")).toHaveLength(2);
    expect(saved[0]).toEqual(["2026-11-24", 20000, "2026-11-24T16:00:00Z", "TRUE"]);
    expect(saved[1]).toEqual(["2026-11-25", 20130, "2026-11-26T00:01:00Z", "TRUE", "Worker"]);
  });

  it("adds historical counts without changing existing finalized worker counts", async () => {
    const store = new StatsSheetsStore("test-spreadsheet");
    const request = vi.fn(async (_path: string, method: string, _data?: unknown) => method === "GET" ?
      { values: [["2026-11-22"]] } : {});
    Object.assign(store, { request });
    expect(await store.importHistoricalMemberSnapshots([
      { date: "2026-11-22", members: 20987 }, { date: "2026-11-25", members: 20803 },
    ])).toEqual({ added: 1, skipped: 1 });
    expect(request.mock.calls[1][2]).toMatchObject({ values: [["2026-11-25", 20803, expect.any(String), "TRUE", "Historical report"]] });
  });

  it("replaces a reconstructed estimate with a confirmed count while preserving worker snapshots", async () => {
    const store = new StatsSheetsStore("test-spreadsheet");
    const request = vi.fn(async (_path: string, method: string, _data?: unknown) => method === "GET" ? { values: [
      ["2026-11-08", 20824, "2026-12-01T12:00:00Z", "TRUE", "Member logs estimate"],
      ["2026-11-11", 20814, "2026-12-01T12:00:00Z", "TRUE", "Historical report"],
      ["2026-11-15", 20900, "2026-11-16T00:00:00Z", "TRUE", "Worker"],
    ] } : {});
    Object.assign(store, { request });
    expect(await store.importHistoricalMemberSnapshots([
      { date: "2026-11-08", members: 20820 }, { date: "2026-11-11", members: 20810 },
      { date: "2026-11-15", members: 20910 },
    ])).toEqual({ added: 1, skipped: 2 });
    expect(request.mock.calls[1][2]).toMatchObject({ data: [{
      range: "CommunityMemberSnapshots!A2:E2",
      values: [["2026-11-08", 20820, expect.any(String), "TRUE", "Historical report"]],
    }] });
  });

  it("adds reconstructed counts only where no verified or worker date exists", async () => {
    const store = new StatsSheetsStore("test-spreadsheet");
    const request = vi.fn(async (_path: string, method: string, _data?: unknown) => method === "GET" ?
      { values: [["2026-11-08"]] } : {});
    Object.assign(store, { request });
    expect(await store.addReconstructedMemberSnapshots([
      { date: "2026-11-08", members: 20824 }, { date: "2026-11-11", members: 20814 },
    ], "2026-12-01T12:00:00Z")).toBe(1);
    expect(request.mock.calls[1][2]).toMatchObject({ values: [
      ["2026-11-11", 20814, "2026-12-01T12:00:00Z", "TRUE", "Member logs estimate"],
    ] });
  });

  it("fetches the seven dashboard ranges in one request and preserves their values", async () => {
    const store = new StatsSheetsStore("test-spreadsheet");
    const request = vi.fn(async (_path: string, _method: string) => ({ valueRanges: [
      { values: [["live-1", "2026-10-08", "user-1", "Player", "channel-1", "general", 2, 0, "2026-10-08T01:00:00Z", "role-1", "FALSE"]] },
      { values: [["history-1", "2026-09-01", "user-1", "Player", "channel-1", "general", 3, 0, "2026-09-01T01:00:00Z", "role-1", "FALSE"]] },
      { values: [["channel-1", "general", "123", "2026-08-31", "running", ""]] },
      { values: [["historyPlan", JSON.stringify({ from: "2024-10-09", until: "2026-10-08" })]] },
      { values: [["roles", JSON.stringify([{ id: "role-1", name: "Players" }])]] },
      { values: [["settings", JSON.stringify({ channelId: "", frequency: "daily", time: "09:00", timeZone: "Asia/Manila" })]] },
      { values: [["lastReport", "daily:2026-10-08"]] },
    ] }));
    Object.assign(store, { request });

    const snapshot = await store.readDashboardSnapshot();
    expect(request).toHaveBeenCalledOnce();
    const [path, method] = request.mock.calls[0];
    expect(method).toBe("GET");
    expect(new URL(`https://sheets.googleapis.com${path}`).searchParams.getAll("ranges")).toHaveLength(7);
    expect(snapshot).toMatchObject({
      rows: [{ userId: "user-1", messages: 2 }], history: [{ messages: 3 }],
      progress: [{ channelId: "channel-1", status: "running" }],
      plan: { from: "2024-10-09" }, roles: [{ name: "Players" }],
      config: { frequency: "daily", time: "09:00" }, lastReport: "daily:2026-10-08",
    });
  });
  it("reads staff activity, the role roster and pins in one batched request", async () => {
    const store = new StatsSheetsStore("test-spreadsheet");
    const request = vi.fn(async (_path: string, _method: string) => ({ valueRanges: [
      { values: [["live", "2026-10-09", "111111111111111111", "Alice", "channel", "general", 4, 0, "2026-10-09T01:00:00Z", "1294024616968323072", "FALSE"]] },
      { values: [] }, { values: [] }, { values: [["historyPlan", JSON.stringify({ from: "2024-10-09", until: "2026-10-08" })]] },
      { values: [["111111111111111111", "Alice", "1294024616968323072", "2026-10-08"]] },
      { values: [["roles", JSON.stringify([{ id: "1294024616968323072", name: "Admin" }])]] },
      { values: [["staffPins", JSON.stringify(["111111111111111111"])], ["staffRosterState", JSON.stringify({ status: "complete", syncedAt: "2026-10-09T00:00:00Z" })]] },
    ] }));
    Object.assign(store, { request });
    const snapshot = await store.readStaffSnapshot();
    expect(request).toHaveBeenCalledOnce();
    const path = request.mock.calls[0][0] as string;
    expect(new URL(`https://sheets.googleapis.com${path}`).searchParams.getAll("ranges")).toHaveLength(7);
    expect(snapshot).toMatchObject({ live: [{ messages: 4 }], roster: [{ name: "Alice", firstSeen: "2026-10-08" }],
      pins: ["111111111111111111"], rosterState: { status: "complete" }, roles: [{ name: "Admin" }] });
  });

  it("clears roster rows for members who lost both staff roles", async () => {
    const store = new StatsSheetsStore("test-spreadsheet");
    const request = vi.fn(async (_path: string, method: string, _data?: unknown) => method === "GET" ?
      { values: [["one"], ["two"]] } : {});
    Object.assign(store, { request });
    await store.saveStaffRoster([{ id: "111111111111111111", name: "Alice", roleIds: ["1294024616968323072"], firstSeen: "2026-10-08" }]);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1][0]).toContain("ServerStatsStaffRoster!A2%3AD3");
    expect(request.mock.calls[1][1]).toBe("PUT");
    expect(request.mock.calls[1][2]).toMatchObject({ values: [
      ["111111111111111111", "Alice", "1294024616968323072", "2026-10-08"], ["", "", "", ""],
    ] });
  });
});
