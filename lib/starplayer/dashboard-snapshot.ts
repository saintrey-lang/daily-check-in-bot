import { starplayerSummary } from "./core";
import { StarplayerSheetsStore } from "./sheets";

type Snapshot = Awaited<ReturnType<typeof loadSnapshot>>;
let cached: { at: number; value: Snapshot } | null = null;
let loading: Promise<Snapshot> | null = null;

async function loadSnapshot() {
  const store = new StarplayerSheetsStore();
  await store.setup();
  const submissions = await store.readSubmissions();
  const [forumPosts, forumSyncedAt, roleMembers, roleSyncedAt] = await Promise.all([
    store.readForumPosts(), store.readForumSyncTime(), store.readRoleMembers(), store.readRoleSyncTime(),
  ]);
  return { ...starplayerSummary(submissions), forumPosts, forumSyncedAt, roleMembers, roleSyncedAt };
}

export async function starplayerDashboardSnapshot(): Promise<Snapshot> {
  if (cached && Date.now() - cached.at < 30_000) return cached.value;
  if (!loading) {
    loading = loadSnapshot();
  }
  try {
    const value = await loading;
    cached = { at: Date.now(), value };
    return value;
  } catch (error) {
    if (cached && Date.now() - cached.at < 120_000 &&
      ((error as { status?: number })?.status === 429 || (error as { code?: number })?.code === 429)) return cached.value;
    throw error;
  } finally {
    loading = null;
  }
}

