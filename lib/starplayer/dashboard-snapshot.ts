import { starplayerSummary } from "./core";
import { StarplayerSheetsStore } from "./sheets";

export async function starplayerDashboardSnapshot() {
  const store = new StarplayerSheetsStore();
  await store.setup();
  const submissions = await store.readSubmissions();
  const [forumPosts, forumSyncedAt, roleMembers, roleSyncedAt] = await Promise.all([
    store.readForumPosts(), store.readForumSyncTime(), store.readRoleMembers(), store.readRoleSyncTime(),
  ]);
  return { ...starplayerSummary(submissions), forumPosts, forumSyncedAt, roleMembers, roleSyncedAt };
}
