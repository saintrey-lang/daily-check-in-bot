import { starplayerDashboardSnapshot } from "@/lib/starplayer/dashboard-snapshot";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await starplayerDashboardSnapshot());
  } catch (error) {
    console.error("Could not load Starplayer submissions.", error);
    return Response.json({ error: "Starplayer submissions are unavailable. Share the Starplayer Sheet with the dashboard service account as Editor." }, { status: 503 });
  }
}
