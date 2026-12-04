import { defaultConfig, localDateAt } from "@/lib/checkin/core";
import { parseHistoricalMembers } from "@/lib/community/core";
import { StatsSheetsStore } from "@/lib/stats/sheets";
import { requireAdmin } from "@/lib/admin/auth";
import { requireSameOrigin } from "@/lib/request";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const unauthorized = requireAdmin(request);
  if (unauthorized) return unauthorized;
  const denied = requireSameOrigin(request);
  if (denied) return denied;
  try {
    const body = await request.json() as { rows?: unknown };
    const today = localDateAt(new Date(), process.env.CHECKIN_TIMEZONE?.trim() || "Asia/Manila");
    const entries = parseHistoricalMembers(body.rows as string, today);
    const store = new StatsSheetsStore(defaultConfig(process.env).sheetId);
    await store.setup();
    const result = await store.importHistoricalMemberSnapshots(entries);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof Error && /^(Enter|Line \d+:)/.test(error.message)) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    console.error("Could not import historical member totals.", error);
    return Response.json({ error: "Could not import historical member totals." }, { status: 503 });
  }
}
