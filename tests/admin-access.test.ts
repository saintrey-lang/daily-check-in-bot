import { scryptSync } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAdminToken, validAdminToken, verifyAdminCredentials } from "../lib/admin/auth";
import { GET as getStatus } from "../app/api/status/route";
import { GET as getStats } from "../app/api/stats/route";
import { GET as getStaff } from "../app/api/staff/route";
import { GET as getCommunity } from "../app/api/community-summary/route";
import { GET as getChecklist } from "../app/api/channel-checklist/route";
import { POST as startRun } from "../app/api/start/route";
import { POST as saveHistoricalMembers } from "../app/api/community-summary/history/route";
import { POST as signIn } from "../app/api/admin/login/route";
import { GET as getAdminStarplayer } from "../app/api/starplayer/admin-summary/route";
import { GET as getPublicStarplayer } from "../app/api/starplayer/status/route";

vi.mock("../lib/starplayer/dashboard-snapshot", () => ({
  starplayerDashboardSnapshot: vi.fn(async () => ({ totalSubmissions: 10, uniquePlayers: 2, completedTasks: 8 })),
}));

const secret = "unit-test-session-secret-32-bytes-long-2026";
const salt = "00112233445566778899aabbccddeeff";
const password = "only-for-the-test";

beforeEach(() => {
  vi.stubEnv("ADMIN_SESSION_SECRET", secret);
  vi.stubEnv("ADMIN_PASSWORD_HASH", `${salt}:${scryptSync(password, Buffer.from(salt, "hex"), 32).toString("hex")}`);
});
afterEach(() => vi.unstubAllEnvs());

describe("private admin access", () => {
  it("accepts only the configured username and password, without exposing the password to the client", () => {
    expect(verifyAdminCredentials("ADMIN", password)).toBe(true);
    expect(verifyAdminCredentials("admin", password)).toBe(false);
    expect(verifyAdminCredentials("ADMIN", "incorrect")).toBe(false);
  });

  it("rejects tampered and expired sessions", () => {
    const token = createAdminToken(Date.parse("2026-12-04T04:00:00Z"));
    expect(validAdminToken(token, Date.parse("2026-12-04T04:05:00Z"))).toBe(true);
    expect(validAdminToken(`${token.slice(0, -1)}${token.endsWith("x") ? "y" : "x"}`, Date.parse("2026-12-04T04:05:00Z"))).toBe(false);
    expect(validAdminToken(token, Date.parse("2026-12-05T04:00:00Z"))).toBe(false);
  });

  it("protects private dashboards and mutations at the API, even if a tab URL is known", async () => {
    const request = new Request("https://dashboard.example.com/api/status");
    for (const handler of [getStatus, getStats, getStaff, getCommunity, getChecklist, getAdminStarplayer]) {
      expect((await handler(request)).status).toBe(401);
    }
    const mutation = new Request("https://dashboard.example.com/api/start", {
      method: "POST", headers: { origin: "https://dashboard.example.com" },
    });
    expect((await startRun(mutation)).status).toBe(401);
    expect((await saveHistoricalMembers(mutation)).status).toBe(401);
  });

  it("returns the sheet link only from the signed-in Starplayer summary", async () => {
    const publicData = await (await getPublicStarplayer()).json();
    expect(publicData.totalSubmissions).toBe(10);
    expect(publicData).not.toHaveProperty("sheetUrl");

    const request = new Request("https://dashboard.example.com/api/starplayer/admin-summary", {
      headers: { cookie: `gs_admin=${createAdminToken()}` },
    });
    const response = await getAdminStarplayer(request);
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect((await response.json()).sheetUrl).toMatch(/^https:\/\/docs\.google\.com\/spreadsheets\/d\//);
  });

  it("sets an HttpOnly session cookie only after a valid same-origin sign-in", async () => {
    const login = (entered: string, origin = "https://dashboard.example.com") => signIn(new Request("https://dashboard.example.com/api/admin/login", {
      method: "POST", headers: { origin, "Content-Type": "application/json", "x-forwarded-for": "test-admin-login" },
      body: JSON.stringify({ username: "ADMIN", password: entered }),
    }));
    expect((await login(password, "https://another.example.com")).status).toBe(403);
    expect((await login("incorrect")).headers.get("set-cookie")).toBeNull();
    const response = await login(password);
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    expect(response.headers.get("set-cookie")).toContain("Secure");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
