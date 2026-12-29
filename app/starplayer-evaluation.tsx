"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { STARPLAYER_CATEGORIES, todayInManila, type StarplayerSubmission } from "@/lib/starplayer/core";
import { TIER_RULES, type Evaluation, type ManualTaskCredit, type MonthlyVerification, type SubmissionReview } from "@/lib/starplayer/evaluation";

type ReviewedSubmission = StarplayerSubmission & { review: SubmissionReview | null };
type EvaluationResponse = { month: string; closed: boolean; stale: boolean; players: Evaluation[]; submissions: ReviewedSubmission[] };
type VerificationDraft = { additionalValidPosts: number; manualTasks: ManualTaskCredit[]; events: number; responsive: boolean; timely: boolean; notes: string };
const emptyDraft: VerificationDraft = { additionalValidPosts: 0, manualTasks: [], events: 0, responsive: false, timely: false, notes: "" };

function lastDayOfMonth(month: string): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return todayInManila();
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10);
}

function safeLink(value: string): string | null {
  try { const url = new URL(value); return url.protocol === "https:" ? url.href : null; } catch { return null; }
}

function safeAvatar(value: string): string | null {
  try { const url = new URL(value); return url.protocol === "https:" && url.hostname === "cdn.discordapp.com" ? url.href : null; } catch { return null; }
}

export default function StarplayerEvaluation() {
  const [month, setMonth] = useState(todayInManila().slice(0, 7));
  const [data, setData] = useState<EvaluationResponse | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<VerificationDraft>(emptyDraft);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [working, setWorking] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    const response = await fetch(`/api/starplayer/evaluation?month=${encodeURIComponent(month)}`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not load SP Evaluation.");
    setData(result as EvaluationResponse);
    setSelectedId((previous) => (result as EvaluationResponse).players.some((player) => player.userId === previous) ? previous : (result as EvaluationResponse).players[0]?.userId || "");
    setError("");
  }, [month]);

  useEffect(() => {
    setData(null); setError(""); setNotice("");
    void refresh().catch((caught) => setError(caught instanceof Error ? caught.message : "Could not load SP Evaluation."));
  }, [refresh]);

  const selected = data?.players.find((player) => player.userId === selectedId);
  useEffect(() => {
    const item: MonthlyVerification | null = selected?.verification ?? null;
    setDraft(item ? { additionalValidPosts: item.additionalValidPosts, manualTasks: item.manualTasks ?? [], events: item.events,
      responsive: item.responsive, timely: item.timely, notes: item.notes } : emptyDraft);
  }, [selected?.userId, selected?.verification]);

  async function update(body: Record<string, unknown>, label: string) {
    setWorking(label); setError(""); setNotice("");
    try {
      const response = await fetch("/api/starplayer/evaluation", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save evaluation.");
      await refresh();
      setNotice("Evaluation saved.");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not save evaluation."); }
    finally { setWorking(""); }
  }

  function saveVerification(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    void update({ action: "verification", month, userId: selected.userId, ...draft }, "verification");
  }

  function editManualTask(index: number, change: Partial<ManualTaskCredit>) {
    setDraft((previous) => ({ ...previous, manualTasks: previous.manualTasks.map((item, position) => position === index ? { ...item, ...change } : item) }));
  }

  const latestTaskDate = month === todayInManila().slice(0, 7) ? todayInManila() : lastDayOfMonth(month);

  const filtered = data?.players.filter((player) => `${player.displayName} ${player.username} ${player.userId}`.toLowerCase().includes(query.toLowerCase().trim())) ?? [];
  const submissions = data?.submissions.filter((entry) => entry.userId === selectedId) ?? [];
  const reward = TIER_RULES.find((rule) => rule.name === selected?.tier);
  return <section className="sp-evaluation">
    <div className="section-head sp-evaluation-head"><div><span className="eyebrow">PRIVATE COMMAND CENTER / STARPLAYER</span>
      <h2>SP Evaluation</h2><p>Review monthly evidence and calculate the highest qualifying reward tier.</p></div>
      <label>Evaluation month <input type="month" value={month} max={todayInManila().slice(0, 7)} onChange={(event) => setMonth(event.target.value)} /></label>
    </div>
    <div className="sp-evaluation-rule-note"><strong>How entries count</strong><span>Approved Strategy &amp; Tips and Version Discussion entries count as distinct official tasks by date and title. Approved Engagement and Others entries count as one valid comment/post each. Staff can credit verified work submitted through admins below; record its date and evidence, and do not count an approved submission twice. Unreviewed and rejected entries count as zero.</span></div>
    <div className="sp-evaluation-tiers">{TIER_RULES.map((rule) => <article key={rule.name}>
      <span className="eyebrow">{rule.name.toUpperCase()} TIER</span><strong>${rule.usd} <small>USD / month</small></strong>
      <p>Mythic Relic ×{rule.relics} · {rule.posts} valid posts · {rule.events} events</p>
      <p>{rule.weeklyTasks} tasks / full week <b>{rule.taskJoin.toUpperCase()}</b> {rule.monthlyTasks} tasks / month</p>
    </article>)}</div>
    {error && <div className="error banner" role="alert">{error} <button type="button" onClick={() => void refresh().catch((caught) => setError(caught instanceof Error ? caught.message : "Could not load SP Evaluation."))}>Retry</button></div>}
    {notice && <div className="notice" role="status">{notice}</div>}
    {!data ? <div className="loading">Loading SP Evaluation…</div> : <>
      <p className="sp-evaluation-context">{data.closed ? "Closed month · recommendation ready for admin review" : "Current month · provisional recommendation until month close"} · {data.players.length} players · {data.submissions.filter((entry) => !entry.review).length} pending submissions · Manila time. {data.stale ? "Showing a recent cached view while Google Sheets is busy. " : ""}No rewards are sent automatically.</p>
      <div className="sp-evaluation-layout"><aside className="sp-evaluation-roster">
        <label>Find a Starplayer<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name or Discord ID" /></label>
        <div className="sp-evaluation-player-list">{filtered.map((player) => <button key={player.userId} type="button" className={selectedId === player.userId ? "selected" : ""} onClick={() => setSelectedId(player.userId)}>
          <span><strong>{player.displayName}</strong><small>@{player.username || player.userId}</small></span>
          <b>{player.tier ?? (player.pending ? `${player.pending} to review` : player.submitted ? `${player.submitted} submitted` : "—")}</b>
        </button>)}</div>
        {!filtered.length && <p className="empty-state">No players match this search.</p>}
      </aside>
      <div className="sp-evaluation-detail">{selected ? <>
        <div className="sp-evaluation-player-head"><div className="sp-evaluation-identity">
          {safeAvatar(selected.avatarUrl) ? <img src={safeAvatar(selected.avatarUrl)!} alt="" /> : <span className="sp-evaluation-avatar">{selected.displayName.slice(0, 1).toUpperCase()}</span>}
          <div><span className="eyebrow">{selected.hasSpRole ? "SP ROLE MEMBER" : "SUBMITTER / ROLE NOT SYNCED"}</span><h3>{selected.displayName}</h3><small>@{selected.username || selected.userId} · {selected.userId}</small></div></div>
          <div className="sp-evaluation-award"><span className="eyebrow">RECOMMENDED TIER</span><strong>{selected.tier ?? "No tier yet"}</strong><span>{reward ? `$${reward.usd} USD + ${reward.relics} Mythic Relics` : "No reward recommended"}</span></div>
        </div>
        {reward && <div className="sp-evaluation-benefits"><b>Listed tier benefits</b><span>{reward.benefits.join(" · ")}</span></div>}
        <div className="sp-evaluation-stats"><div><b>{selected.approvedTasks}</b><span>Approved official tasks</span><small>{selected.approvedSubmissionTasks} reviewed submissions + {selected.manualTaskCredits} staff credits</small></div><div><b>{selected.validPosts}</b><span>Valid comments/posts</span><small>{selected.approvedPostEntries} approved entries + {selected.verification?.additionalValidPosts ?? 0} staff verified</small></div>
          <div><b>{selected.verification?.events ?? 0}</b><span>Verified events</span></div><div><b>{selected.pending}</b><span>Pending review</span><small>{selected.rejected} rejected</small></div></div>
        <div className="sp-evaluation-weeks"><h4>Full Monday–Sunday weeks in {month}</h4><div>{selected.weeks.map((week) => <span key={week.start}>{week.start.slice(5)}–{week.end.slice(5)} <b>{week.tasks} tasks</b></span>)}</div></div>
        {selected.nextTier ? <div className="sp-evaluation-gaps"><h4>To reach {selected.nextTier}</h4><ul>{selected.missing.map((gap) => <li key={gap}>{gap}</li>)}</ul></div> : <div className="sp-evaluation-gaps"><h4>Dark Star criteria met</h4><p>Review the evidence before fulfilling rewards.</p></div>}
        <form className="sp-evaluation-form" onSubmit={saveVerification}><h4>Verify monthly activity</h4>
          <p>Enter the count of comments/posts verified by staff beyond approved Engagement and Others entries. Add separately verified official tasks by date so they also count toward the correct full week.</p>
          <div className="sp-evaluation-fields"><label>Staff-verified additional comments/posts<input type="number" min="0" max="100000" step="1" value={draft.additionalValidPosts} onChange={(event) => setDraft({ ...draft, additionalValidPosts: Number(event.target.value) })} required /></label>
            <label>Events participated<input type="number" min="0" max="100" step="1" value={draft.events} onChange={(event) => setDraft({ ...draft, events: Number(event.target.value) })} required /></label></div>
          <div className="sp-evaluation-manual-tasks"><div className="sp-evaluation-manual-head"><div><h5>Official tasks sent through staff</h5><small>{draft.manualTasks.reduce((sum, item) => sum + (Number.isFinite(item.count) ? item.count : 0), 0)} additional approved tasks this month</small></div>
            <button type="button" disabled={Boolean(working) || draft.manualTasks.length >= 31} onClick={() => setDraft((previous) => ({ ...previous, manualTasks: [...previous.manualTasks, { taskDate: latestTaskDate, count: 1, note: "" }] }))}>+ Add task credit</button></div>
            {draft.manualTasks.map((item, index) => <div className="sp-evaluation-manual-row" key={index}>
              <label>Task date<input type="date" min={`${month}-01`} max={latestTaskDate} value={item.taskDate} onChange={(event) => editManualTask(index, { taskDate: event.target.value })} required /></label>
              <label>Approved tasks<input type="number" min="1" max="100" step="1" value={item.count} onChange={(event) => editManualTask(index, { count: Number(event.target.value) })} required /></label>
              <label>Evidence / source<input maxLength={200} value={item.note} onChange={(event) => editManualTask(index, { note: event.target.value })} placeholder="Admin submission, link, or review note" /></label>
              <button type="button" aria-label={`Remove task credit ${index + 1}`} onClick={() => setDraft((previous) => ({ ...previous, manualTasks: previous.manualTasks.filter((_, position) => position !== index) }))}>Remove</button>
            </div>)}
            {!draft.manualTasks.length && <small>No staff-submitted tasks credited yet. Comments/posts entered above contribute to the post count, not official tasks.</small>}
          </div>
          <label className="sp-evaluation-check"><input type="checkbox" checked={draft.responsive} onChange={(event) => setDraft({ ...draft, responsive: event.target.checked })} /> Responded to official requests and provided feedback</label>
          <label className="sp-evaluation-check"><input type="checkbox" checked={draft.timely} onChange={(event) => setDraft({ ...draft, timely: event.target.checked })} /> Completed tasks promptly and promoted related topics (Dark Star)</label>
          <label>Verification notes<textarea value={draft.notes} maxLength={500} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} placeholder="Evidence links, event names, and review notes" /></label>
          <div className="sp-evaluation-save"><small>{selected.verification?.updatedAt ? `Last verified ${new Date(selected.verification.updatedAt).toLocaleString("en-US", { timeZone: "Asia/Manila" })} PHT` : "Not verified yet"}</small><button type="submit" className="primary" disabled={Boolean(working)}>{working === "verification" ? "Saving…" : "Save verification"}</button></div>
        </form>
        <div className="starplayer-panel sp-evaluation-submissions"><div className="panel-head"><h3>Submission review</h3><span>{submissions.length} entries · {selected.pending} pending</span></div>
          {submissions.length ? <div className="sp-evaluation-entry-list">{submissions.map((entry) => <article key={entry.id}>
            <div><span className="eyebrow">{STARPLAYER_CATEGORIES.find((category) => category.id === entry.category)?.label} · {entry.taskDate}</span><h4>{entry.taskTitle || "Untitled submission"}</h4>
              <p>{safeLink(entry.link) && <a href={safeLink(entry.link)!} target="_blank" rel="noreferrer">Open submission ↗</a>}{entry.attachmentName && safeLink(entry.messageUrl) && <a href={safeLink(entry.messageUrl)!} target="_blank" rel="noreferrer">View attachment ↗</a>}</p></div>
            <div className="sp-evaluation-review"><span className={`sp-evaluation-status ${entry.review?.status || "pending"}`}>{entry.review?.status || "Pending"}</span>
              <input aria-label={`Reviewer note for ${entry.taskTitle || entry.id}`} maxLength={300} placeholder="Review note (optional)" value={reviewNotes[entry.id] ?? entry.review?.note ?? ""} onChange={(event) => setReviewNotes({ ...reviewNotes, [entry.id]: event.target.value })} />
              <div><button type="button" disabled={Boolean(working)} onClick={() => void update({ action: "review", submissionId: entry.id, status: "approved", note: reviewNotes[entry.id] ?? entry.review?.note ?? "" }, entry.id)}>Approve</button>
                <button type="button" disabled={Boolean(working)} onClick={() => void update({ action: "review", submissionId: entry.id, status: "rejected", note: reviewNotes[entry.id] ?? entry.review?.note ?? "" }, entry.id)}>Reject</button></div></div>
          </article>)}</div> : <p className="empty-state">No submissions recorded for this player in {month}.</p>}
        </div>
      </> : <p className="empty-state">No Starplayers or submissions recorded for {month}.</p>}</div></div>
    </>}
  </section>;
}
