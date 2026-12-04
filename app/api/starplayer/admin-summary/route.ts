import { requireAdmin } from "@/lib/admin/auth";
import { starplayerDashboardSnapshot } from "@/lib/starplayer/dashboard-snapshot";
import { starplayerSheetId } from "@/lib/starplayer/sheets";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const summary = await starplayerDashboardSnapshot();
    return Response.json({ ...summary, sheetUrl: `https://docs.google.com/spreadsheets/d/${starplayerSheetId()}/edit` },
      { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load private Starplayer summary.", error);
    return Response.json({ error: "Starplayer Summary is unavailable. Please try again." }, { status: 503 });
  }
}
