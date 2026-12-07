import { starplayerDashboardSnapshot } from "@/lib/starplayer/dashboard-snapshot";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const summary = await starplayerDashboardSnapshot();
    return Response.json({
      totalSubmissions: summary.totalSubmissions, uniquePlayers: summary.uniquePlayers,
      completedTasks: summary.completedTasks, categories: summary.categories, players: summary.players,
      forumPosts: summary.forumPosts, forumSyncedAt: summary.forumSyncedAt,
      roleMembers: summary.roleMembers, roleSyncedAt: summary.roleSyncedAt,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not load Starplayer submissions.", error);
    return Response.json({ error: "Starplayer submissions are unavailable. Share the Starplayer Sheet with the dashboard service account as Editor." }, { status: 503 });
  }
}
