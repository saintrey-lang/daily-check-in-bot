import { ChannelType, Client, DiscordAPIError, Events, PermissionFlagsBits, type ForumChannel, type ThreadChannel } from "discord.js";
import { STARPLAYER_FORUM_ID, type StarplayerForumPost } from "../lib/starplayer/core";
import { StarplayerSheetsStore } from "../lib/starplayer/sheets";

export async function listForumThreads(forum: ForumChannel): Promise<ThreadChannel[]> {
  const threads = new Map<string, ThreadChannel>();
  const active = await forum.threads.fetchActive();
  for (const thread of active.threads.values()) threads.set(thread.id, thread);

  let before: Date | undefined;
  let previousCursor = "";
  while (true) {
    const page = await forum.threads.fetchArchived({ type: "public", limit: 100, ...(before ? { before } : {}) });
    for (const thread of page.threads.values()) threads.set(thread.id, thread);
    const oldest = [...page.threads.values()].at(-1);
    const cursor = oldest?.archiveTimestamp;
    if (!page.hasMore || !cursor) break;
    if (String(cursor) === previousCursor) throw new Error("Forum archive pagination stopped advancing.");
    before = new Date(cursor);
    previousCursor = String(cursor);
  }
  return [...threads.values()];
}

export async function forumPost(thread: ThreadChannel, forum: ForumChannel, guildId: string): Promise<StarplayerForumPost> {
  const starter = await thread.fetchStarterMessage().catch((error: unknown) => {
    // Discord can retain a forum thread after its starter message was removed.
    if (error instanceof DiscordAPIError && error.code === 10008) return null;
    throw error;
  });
  const attachments = starter?.attachments.map((attachment) => ({
    name: attachment.name, url: attachment.url,
    image: !!attachment.contentType?.startsWith("image/") || /\.(png|jpe?g|gif|webp|avif)$/i.test(attachment.name),
  })) ?? [];
  for (const embed of starter?.embeds ?? []) {
    const image = embed.image?.proxyURL || embed.thumbnail?.proxyURL;
    if (image && !attachments.some((attachment) => attachment.url === image)) {
      attachments.push({ name: "Post image", url: image, image: true });
    }
  }
  const names = new Map(forum.availableTags.map((tag) => [tag.id, tag.name]));
  return {
    id: thread.id, title: thread.name, authorId: starter?.author.id ?? thread.ownerId ?? "",
    authorName: starter?.member?.displayName ?? starter?.author.globalName ?? starter?.author.username ?? "Discord member",
    createdAt: thread.createdAt?.toISOString() ?? starter?.createdAt.toISOString() ?? "",
    content: starter?.content ?? "", attachments,
    tags: thread.appliedTags.map((id) => names.get(id)).filter((name): name is string => !!name),
    url: `https://discord.com/channels/${guildId}/${thread.id}`,
    replyCount: Math.max(0, (thread.messageCount ?? 1) - 1),
  };
}

export function attachStarplayerForum(client: Client, guildId: string): void {
  const store = new StarplayerSheetsStore();
  let busy = false;
  let pending = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function sync(): Promise<void> {
    if (!client.isReady()) return;
    if (busy) { pending = true; return; }
    busy = true;
    try {
      const channel = await client.channels.fetch(STARPLAYER_FORUM_ID);
      if (channel?.type !== ChannelType.GuildForum || channel.guildId !== guildId) {
        throw new Error(`SP Comp channel ${STARPLAYER_FORUM_ID} is not a forum in the configured server.`);
      }
      const permissions = channel.permissionsFor(client.user!);
      if (!permissions?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory])) {
        throw new Error("The bot needs View Channel and Read Message History in the SP Comp forum.");
      }
      const threads = await listForumThreads(channel);
      const posts: StarplayerForumPost[] = [];
      // A failed fetch aborts the snapshot, so the site keeps the last complete set.
      for (let index = 0; index < threads.length; index += 5) {
        posts.push(...await Promise.all(threads.slice(index, index + 5).map((thread) => forumPost(thread, channel, guildId))));
      }
      await store.setup();
      await store.replaceForumPosts(posts);
      console.info(`SP Comp forum synced: ${posts.length} posts.`);
    } catch (error) {
      console.error("Could not sync SP Comp forum; retrying.", error);
    } finally {
      busy = false;
      if (pending) { pending = false; schedule(); }
    }
  }

  function schedule(): void {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = undefined; void sync(); }, 8_000);
  }

  client.once(Events.ClientReady, () => { void sync(); });
  client.on(Events.ThreadCreate, (thread) => { if (thread.parentId === STARPLAYER_FORUM_ID) schedule(); });
  client.on(Events.ThreadUpdate, (_oldThread, thread) => { if (thread.parentId === STARPLAYER_FORUM_ID) schedule(); });
  client.on(Events.ThreadDelete, (thread) => { if (thread.parentId === STARPLAYER_FORUM_ID) schedule(); });
  client.on(Events.MessageUpdate, (_oldMessage, message) => { if (message.channelId && message.channelId !== STARPLAYER_FORUM_ID && message.channel?.isThread() && message.channel.parentId === STARPLAYER_FORUM_ID) schedule(); });
  client.on(Events.MessageCreate, (message) => { if (message.channel?.isThread() && message.channel.parentId === STARPLAYER_FORUM_ID) schedule(); });
  setInterval(() => void sync(), 5 * 60_000);
}
