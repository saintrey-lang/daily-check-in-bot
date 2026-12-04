import { Client, Events, Routes } from "discord.js";
import { STARPLAYER_ROLE_ID, type StarplayerRoleMember } from "../lib/starplayer/core";
import { StarplayerSheetsStore } from "../lib/starplayer/sheets";

type ApiMember = {
  user?: { id: string; username: string; global_name?: string | null; avatar?: string | null };
  nick?: string | null;
  avatar?: string | null;
  roles: string[];
};

function discordAvatar(member: ApiMember, guildId: string): string {
  const user = member.user!;
  if (member.avatar) {
    const ext = member.avatar.startsWith("a_") ? "gif" : "webp";
    return `https://cdn.discordapp.com/guilds/${guildId}/users/${user.id}/avatars/${member.avatar}.${ext}?size=128`;
  }
  if (user.avatar) {
    const ext = user.avatar.startsWith("a_") ? "gif" : "webp";
    return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${ext}?size=128`;
  }
  return `https://cdn.discordapp.com/embed/avatars/${(BigInt(user.id) >> 22n) % 6n}.png`;
}

/** Discord returns at most 1,000 members per page; publish only after the entire server is enumerated. */
export async function listStarplayerMembers(
  getPage: (after?: string) => Promise<ApiMember[]>, guildId: string,
): Promise<StarplayerRoleMember[]> {
  const members: StarplayerRoleMember[] = [];
  let after: string | undefined;
  while (true) {
    const page = await getPage(after);
    for (const member of page) {
      if (!member.user?.id) throw new Error("Discord returned a guild member without a user ID.");
      if (member.roles.includes(STARPLAYER_ROLE_ID)) members.push({
        userId: member.user.id, username: member.user.username,
        displayName: member.nick || member.user.global_name || member.user.username,
        avatarUrl: discordAvatar(member, guildId),
      });
    }
    if (page.length < 1000) return members;
    const last = page.at(-1)!.user!.id;
    if (last === after) throw new Error("Discord member pagination stopped advancing.");
    after = last;
  }
}

export function attachStarplayerMembers(client: Client, guildId: string): void {
  const store = new StarplayerSheetsStore();
  let busy = false;
  async function sync(): Promise<void> {
    if (!client.isReady() || busy) return;
    busy = true;
    try {
      const members = await listStarplayerMembers(async (after) => {
        const page = await client.rest.get(Routes.guildMembers(guildId), {
          query: new URLSearchParams({ limit: "1000", ...(after ? { after } : {}) }),
        });
        if (!Array.isArray(page)) throw new Error("Discord member list response was not an array.");
        return page as ApiMember[];
      }, guildId);
      await store.setup();
      await store.replaceRoleMembers(members);
      console.info(`SP role roster synced: ${members.length} members.`);
    } catch (error) {
      console.error("Could not sync SP role roster; retrying. Check the Discord Server Members Intent if this is a 403.", error);
    } finally {
      busy = false;
    }
  }
  client.once(Events.ClientReady, () => { void sync(); });
  setInterval(() => void sync(), 15 * 60_000);
}
