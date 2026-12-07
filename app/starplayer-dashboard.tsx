"use client";

import { useCallback, useEffect, useState } from "react";
import { STARPLAYER_CATEGORIES, type StarplayerCategory, type StarplayerCategoryCounts, type StarplayerForumPost, type StarplayerRoleMember, type StarplayerSubmission } from "@/lib/starplayer/core";
import StarplayerComp from "./starplayer-comp";

type CornerSection = "submissions" | "profile" | "top" | "comp";
const sections: Array<{ id: CornerSection; label: string }> = [
  { id: "submissions", label: "SUBMISSION TRACKER" }, { id: "profile", label: "SP PROFILE" },
  { id: "top", label: "TOP SP" }, { id: "comp", label: "SP COMP" },
];

type Summary = {
  totalSubmissions: number;
  uniquePlayers: number;
  completedTasks: number;
  categories: Array<{ id: StarplayerCategory; label: string; submissions: number; players: number }>;
  players: Array<{
    userId: string; username: string; displayName: string;
    categories: StarplayerCategory[]; categoryCounts: StarplayerCategoryCounts; submissions: number; latestAt: string;
  }>;
  recent?: StarplayerSubmission[];
  forumPosts: StarplayerForumPost[];
  forumSyncedAt: string | null;
  roleMembers: StarplayerRoleMember[];
  roleSyncedAt: string | null;
  sheetUrl?: string;
};

function safeLink(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch { return null; }
}

function submittedAt(value: string): string {
  return value ? `${value.replace("T", " ").slice(0, 16)} UTC` : "—";
}

function safeAvatar(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "cdn.discordapp.com" ? url.href : null;
  } catch { return null; }
}

export default function StarplayerDashboard({ adminSummary = false }: { adminSummary?: boolean }) {
  const [section, setSection] = useState<CornerSection>("submissions");
  const [profileQuery, setProfileQuery] = useState("");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    const response = await fetch(adminSummary ? "/api/starplayer/admin-summary" : "/api/starplayer/status", { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not load Starplayer submissions.");
    setSummary(result as Summary);
    setError("");
  }, [adminSummary]);

  useEffect(() => {
    void refresh().catch((caught) => setError(caught instanceof Error ? caught.message : "Could not load Starplayer submissions."));
    const timer = window.setInterval(() => { void refresh().catch((caught) => setError(caught instanceof Error ? caught.message : "Could not refresh Starplayer submissions.")); }, 60_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  return <section className="starplayer">
    <div className="section-head starplayer-heading"><div>
      <span className="eyebrow">GOLDEN SPATULA · STARPLAYER</span>
      <h2>{adminSummary ? "Starplayer Summary" : "SP Corner"}</h2>
      <p>{adminSummary ? "Review submissions, completed tasks, and player progress." : "Track submissions, explore Starplayer profiles, and see the SP Comp forum."}</p>
    </div>{adminSummary && summary?.sheetUrl && <a className="sheet-link" href={summary.sheetUrl} target="_blank" rel="noreferrer">Open Starplayer Sheet</a>}</div>
    {!adminSummary && <div className="sp-corner-tabs" role="group" aria-label="SP Corner sections">{sections.map((item) => <button key={item.id} type="button"
      aria-pressed={section === item.id} onClick={() => setSection(item.id)}>{item.label}</button>)}</div>}
    {error && <div className="error banner" role="alert">{error}</div>}
    {!summary ? <div className="loading">Loading {adminSummary ? "Starplayer Summary" : "SP Corner"}…</div> : <div className="sp-section">
    {(adminSummary || section === "submissions") && <>
      <div className="starplayer-totals">
        <div className="stat"><span className="eyebrow">TOTAL SUBMISSIONS</span><b>{summary.totalSubmissions}</b><p>Every recorded entry</p></div>
        <div className="stat"><span className="eyebrow">STARPLAYERS</span><b>{summary.uniquePlayers}</b><p>Unique submitters</p></div>
        <div className="stat"><span className="eyebrow">TASKS FINISHED</span><b>{summary.completedTasks}</b><p>Unique player and category pairs</p></div>
      </div>
      <div className="starplayer-categories">{summary.categories.map((category) => <div className="category-card" key={category.id}>
        <span className="eyebrow">{category.label.toUpperCase()}</span>
        <strong>{category.players} <small>players finished</small></strong>
        <span>{category.submissions} submissions</span>
      </div>)}</div>
      <div className="starplayer-panel"><div className="panel-head"><h3>Player progress</h3><span>{summary.uniquePlayers} players</span></div>
        {summary.players.length ? <div className="table-scroll"><table><thead><tr><th>Starplayer</th>{STARPLAYER_CATEGORIES.map((category) => <th key={category.id}>{category.label}</th>)}<th>Total submissions</th></tr></thead><tbody>
          {summary.players.map((player) => <tr key={player.userId}><td><strong>{player.displayName || player.username}</strong><small>@{player.username}</small></td>
            {STARPLAYER_CATEGORIES.map((category) => {
              const count = player.categoryCounts[category.id];
              return <td key={category.id}><span className={`task-mark ${count ? "done" : ""}`}>{count ? `${count} ${count === 1 ? "Submission" : "Submissions"} Finished` : "—"}</span></td>;
            })}
            <td>{player.submissions}</td></tr>)}
        </tbody></table></div> : <p className="empty-state">No submissions yet. Players can use the pinned category dropdown in the submission channel.</p>}
      </div>
      {adminSummary && <div className="starplayer-panel"><div className="panel-head"><h3>Recent submissions</h3><span>Latest 50</span></div>
        {summary.recent?.length ? <div className="table-scroll"><table><thead><tr><th>Task Date</th><th>Task Title</th><th>Submitted</th><th>Starplayer</th><th>Category</th><th>Submission</th></tr></thead><tbody>
          {summary.recent.map((entry) => <tr key={entry.id}><td>{entry.taskDate || "—"}</td><td>{entry.taskTitle || "—"}</td><td>{submittedAt(entry.submittedAt)}</td><td>{entry.displayName || entry.username}</td><td>{STARPLAYER_CATEGORIES.find((category) => category.id === entry.category)?.label}</td><td className="submission-links">
            {safeLink(entry.link) && <a href={safeLink(entry.link)!} target="_blank" rel="noreferrer">Open link</a>}
            {entry.attachmentName && safeLink(entry.messageUrl) && <a href={safeLink(entry.messageUrl)!} target="_blank" rel="noreferrer">{entry.attachmentName}</a>}
          </td></tr>)}
        </tbody></table></div> : <p className="empty-state">No submissions recorded yet.</p>}
      </div>}
    </>}
    {section === "profile" && (() => {
      const progress = new Map(summary.players.map((player) => [player.userId, player]));
      const matching = [...summary.roleMembers].sort((a, b) =>
        (progress.get(b.userId)?.submissions ?? 0) - (progress.get(a.userId)?.submissions ?? 0) ||
        (progress.get(b.userId)?.categories.length ?? 0) - (progress.get(a.userId)?.categories.length ?? 0) ||
        a.displayName.localeCompare(b.displayName))
        .filter((member) => `${member.displayName} ${member.username} ${member.userId}`.toLowerCase().includes(profileQuery.toLowerCase().trim()));
      return <div className="sp-profile-page"><div className="sp-profile-toolbar">
        <div><span className="eyebrow">THE STARPLAYER ROSTER</span><h3>Meet the SPs</h3>
          <p>{summary.roleMembers.length} players with the SP role · Ranked by submitted tasks</p></div>
        <label className="sp-search">Find a player
          <input value={profileQuery} onChange={(event) => setProfileQuery(event.target.value)} placeholder="Name, username, or Discord ID" /></label>
      </div>
      {summary.roleSyncedAt ? <p className="sp-profile-sync">Role roster refreshed {new Date(summary.roleSyncedAt).toLocaleString("en-US", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" })} PHT · Showing {matching.length} of {summary.roleMembers.length}</p>
        : <p className="sp-profile-sync">Waiting for the first Discord SP role sync. The worker needs the Server Members Intent enabled.</p>}
      <div className="sp-profile-grid">{matching.map((member) => {
        const player = progress.get(member.userId);
        const avatar = safeAvatar(member.avatarUrl);
        return <article className="sp-member-card" key={member.userId}>
          <div className="sp-member-card-top"><span className="eyebrow">GOLDEN SPATULA · STARPLAYER</span><span className="sp-member-badge">✦ SP</span></div>
          <div className="sp-member-identity"><div className="sp-member-avatar"><span>{(member.displayName || member.username).slice(0, 1).toUpperCase()}</span>
            {avatar && <img src={avatar} alt="" loading="lazy" onError={(event) => { event.currentTarget.style.display = "none"; }} />}</div>
            <div><h4>{member.displayName || member.username}</h4><p>@{member.username}</p></div></div>
          <div className="sp-member-metrics"><div><b>{player?.categories.length ?? 0}<small> / 4</small></b><span>Categories</span></div>
            <div><b>{player?.submissions ?? 0}</b><span>Submissions</span></div></div>
          <div className="sp-member-categories">{STARPLAYER_CATEGORIES.map((category) => {
            const count = player?.categoryCounts[category.id] ?? 0;
            return <span key={category.id} className={count ? "complete" : ""}>{category.label} <b>{count || "—"}</b></span>;
          })}</div>
        </article>;
      })}</div>
      {summary.roleSyncedAt && !matching.length && <p className="empty-state">{profileQuery ? "No SP members match that search." : "No members currently have the SP role."}</p>}
      </div>;
    })()}
    {section === "top" && <><p className="sp-context">Ranked by categories completed, then total recorded submissions. These are submission leaders, not official competition results.</p>
      <div className="sp-podium">{summary.players.slice(0, 3).map((player, index) => <article key={player.userId} className="sp-podium-card">
        <span className="eyebrow">#{index + 1} STARPLAYER</span><strong>{player.displayName || player.username}</strong>
        <span>{player.categories.length} / 4 categories</span><small>{player.submissions} {player.submissions === 1 ? "submission" : "submissions"}</small></article>)}</div>
      <div className="starplayer-panel"><div className="panel-head"><h3>Full ranking</h3><span>{summary.players.length} Starplayers</span></div>
        {summary.players.length ? <div className="table-scroll"><table><thead><tr><th>Rank</th><th>Starplayer</th><th>Categories completed</th><th>Submissions</th><th>Latest submission</th></tr></thead><tbody>
          {summary.players.map((player, index) => <tr key={player.userId}><td>#{index + 1}</td><td><strong>{player.displayName || player.username}</strong><small>@{player.username}</small></td><td>{player.categories.length} / 4</td><td>{player.submissions}</td><td>{submittedAt(player.latestAt)}</td></tr>)}
        </tbody></table></div> : <p className="empty-state">Ranking appears after the first recorded submission.</p>}
      </div></>}
    {section === "comp" && <StarplayerComp posts={summary.forumPosts} syncedAt={summary.forumSyncedAt} />}
    </div>}
  </section>;
}
