"use client";

import { useState } from "react";
import { STARPLAYER_FORUM_ID, type StarplayerForumPost } from "@/lib/starplayer/core";

function safeLink(value: string): string | null {
  try { const url = new URL(value); return url.protocol === "https:" ? url.href : null; }
  catch { return null; }
}

function discordImage(value: string): string | null {
  const link = safeLink(value);
  if (!link) return null;
  const host = new URL(link).hostname;
  return host === "cdn.discordapp.com" || host === "media.discordapp.net" || /^images-ext-\d+\.discordapp\.net$/.test(host) ? link : null;
}

function date(value: string): string { return value ? `${value.replace("T", " ").slice(0, 16)} UTC` : "—"; }

export default function StarplayerComp({ posts, syncedAt }: { posts: StarplayerForumPost[]; syncedAt: string | null }) {
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(24);
  const matching = posts.filter((post) => `${post.title} ${post.authorName} ${post.content} ${post.tags.join(" ")}`.toLowerCase().includes(query.toLowerCase().trim()));
  return <>
    <div className="sp-comp-toolbar"><div><span className="eyebrow">DISCORD FORUM · SP COMP</span>
      <h3>{posts.length} community posts</h3>
      <p>{syncedAt ? `Synced ${date(syncedAt)} · updates every few minutes` : "Waiting for the Discord worker's first forum sync."}</p>
    </div><a className="sheet-link" href={`https://discord.com/channels/1293483684888055840/${STARPLAYER_FORUM_ID}`} target="_blank" rel="noreferrer">Open Discord forum</a></div>
    <label className="sp-search sp-comp-search">Search posts
      <input value={query} onChange={(event) => { setQuery(event.target.value); setVisible(24); }} placeholder="Title, creator, tag, or post text…" />
    </label>
    {matching.length ? <>
      <div className="sp-forum-grid">{matching.slice(0, visible).map((post) => {
        const images = post.attachments.filter((attachment) => attachment.image && discordImage(attachment.url));
        const files = post.attachments.filter((attachment) => !attachment.image || !discordImage(attachment.url));
        return <article className="sp-forum-card" key={post.id}>
          {images.length > 0 && <div className="sp-forum-images">{images.map((attachment) => <a key={attachment.url} href={safeLink(attachment.url) ?? post.url} target="_blank" rel="noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={discordImage(attachment.url)!} alt={attachment.name || post.title} loading="lazy" />
          </a>)}</div>}
          <div className="sp-forum-content"><span className="eyebrow">{date(post.createdAt)}</span><h4>{post.title}</h4>
            <p className="sp-forum-byline">By {post.authorName || "Discord member"} · {post.replyCount} replies</p>
            {post.tags.length > 0 && <div className="sp-forum-tags">{post.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>}
            {post.content && (post.content.length > 240 ? <details className="sp-forum-text"><summary>{post.content.slice(0, 240)}… Read full post</summary><p>{post.content}</p></details>
              : <p className="sp-forum-text">{post.content}</p>)}
            {files.length > 0 && <div className="sp-forum-files">{files.map((attachment) => safeLink(attachment.url) && <a key={attachment.url} href={safeLink(attachment.url)!} target="_blank" rel="noreferrer">{attachment.name || "Attachment"}</a>)}</div>}
            {safeLink(post.url) && <a className="sp-forum-open" href={post.url} target="_blank" rel="noreferrer">View post in Discord →</a>}
          </div>
        </article>;
      })}</div>
      {matching.length > visible && <button className="sp-load-more" type="button" onClick={() => setVisible((count) => count + 24)}>Show more posts · {matching.length - visible} remaining</button>}
    </> : <p className="starplayer-panel empty-state">{!syncedAt ? "Forum posts will appear after the bot reads this channel. It needs View Channel and Read Message History permission." : query ? "No posts match your search." : "The forum has no posts yet."}</p>}
  </>;
}
