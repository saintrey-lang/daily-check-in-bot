import { defaultConfig, localDateAt } from "@/lib/checkin/core";
import { communityReport } from "@/lib/community/core";
import { statsDashboardSnapshot } from "@/lib/stats/dashboard-snapshot";
import { StatsSheetsStore } from "@/lib/stats/sheets";
import { requireAdmin } from "@/lib/admin/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const offset = Number(new URL(request.url).searchParams.get("offset") ?? "0");
    if (!Number.isInteger(offset) || offset < 0 || offset > 156) {
      return Response.json({ error: "Choose a valid report week." }, { status: 400 });
    }
    const [stats, snapshots] = await Promise.all([
      statsDashboardSnapshot(),
      new StatsSheetsStore(defaultConfig(process.env).sheetId).readMemberSnapshots(),
    ]);
    // The worker buckets every message and member snapshot in CHECKIN_TIMEZONE.
    const timeZone = process.env.CHECKIN_TIMEZONE?.trim() || "Asia/Manila";
    const today = localDateAt(new Date(), timeZone);
    const input = { ...stats, snapshots, today, offset };
    return Response.json({
      midweek: communityReport({ ...input, kind: "midweek" }),
      weekly: communityReport({ ...input, kind: "weekly" }),
      timeZone, today, offset,
      sheetUrl: `https://docs.google.com/spreadsheets/d/${defaultConfig(process.env).sheetId}/edit`,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load community summary.", error);
    const quota = error instanceof Error && /quota exceeded|rate limit|read requests per minute/i.test(error.message);
    return Response.json({ error: quota ? "Google Sheets is busy. Please retry in about a minute." : "Could not load the community summary." },
      { status: quota ? 429 : 503, headers: quota ? { "Retry-After": "60" } : undefined });
  }
}
