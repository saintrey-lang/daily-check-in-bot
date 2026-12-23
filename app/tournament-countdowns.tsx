"use client";

import { useEffect, useState, type FormEvent } from "react";
import { COUNTDOWN_KINDS, type CountdownKind, type TournamentCountdown } from "@/lib/tournament-countdowns/core";

type ResponseData = { countdowns: TournamentCountdown[]; channelId: string; timeZone: string };
type Draft = { title: string; description: string; startsAt: string; endsAt: string; enabled: boolean };
const GUILD = "1293483684888055840";

function localInput(value: string): string {
  if (!value || !Number.isFinite(Date.parse(value))) return "";
  return new Date(Date.parse(value) + 8 * 3_600_000).toISOString().slice(0, 16);
}

function iso(value: string): string {
  if (!value) return "";
  const date = new Date(`${value}+08:00`);
  return Number.isFinite(date.getTime()) ? date.toISOString() : "";
}

function draftFrom(item: TournamentCountdown): Draft {
  return { title: item.title, description: item.description, startsAt: localInput(item.startsAt),
    endsAt: localInput(item.endsAt), enabled: item.revision ? item.enabled : true };
}

function remaining(target: string, now: number): string {
  const seconds = Math.max(0, Math.floor((Date.parse(target) - now) / 1000));
  if (!Number.isFinite(seconds)) return "Set a time";
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor(seconds % 86_400 / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  return `${days ? `${days}d ` : ""}${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m ${String(seconds % 60).padStart(2, "0")}s`;
}

function countdownState(draft: Draft, now: number): { label: string; value: string } {
  const start = Date.parse(iso(draft.startsAt));
  const end = Date.parse(iso(draft.endsAt));
  if (!draft.enabled) return { label: "PAUSED", value: "—" };
  if (!Number.isFinite(start) || !Number.isFinite(end)) return { label: "READY TO SCHEDULE", value: "—" };
  if (now < start) return { label: "STARTS IN", value: remaining(iso(draft.startsAt), now) };
  if (now < end) return { label: "LIVE · ENDS IN", value: remaining(iso(draft.endsAt), now) };
  return { label: "TOURNAMENT ENDED", value: "00h 00m 00s" };
}

export default function TournamentCountdowns() {
  const [items, setItems] = useState<TournamentCountdown[]>([]);
  const [drafts, setDrafts] = useState<Partial<Record<CountdownKind, Draft>>>({});
  const [loaded, setLoaded] = useState(false);
  const [working, setWorking] = useState<CountdownKind | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(Date.now());
  const channelUrl = `https://discord.com/channels/${GUILD}/1585136571214991481`;

  async function refresh() {
    const response = await fetch("/api/tournament-countdowns", { cache: "no-store" });
    const result: ResponseData & { error?: string } = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not load tournament countdowns.");
    setItems(result.countdowns);
    setDrafts(Object.fromEntries(result.countdowns.map((item) => [item.kind, draftFrom(item)])));
    setLoaded(true);
  }

  useEffect(() => {
    void refresh().catch((caught) => { setError(caught instanceof Error ? caught.message : "Could not load countdowns."); setLoaded(true); });
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  function update(kind: CountdownKind, changes: Partial<Draft>) {
    setDrafts((previous) => ({ ...previous, [kind]: { ...previous[kind]!, ...changes } }));
  }

  async function send(kind: CountdownKind, action: "save" | "publish", event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const current = items.find((item) => item.kind === kind);
    const draft = drafts[kind];
    if (!current || !draft) return;
    setWorking(kind); setError(""); setNotice("");
    try {
      const body = action === "save" ? { action, kind, revision: current.revision,
        title: draft.title, description: draft.description,
        startsAt: iso(draft.startsAt), endsAt: iso(draft.endsAt), enabled: draft.enabled }
        : { action, kind, revision: current.revision };
      const response = await fetch("/api/tournament-countdowns", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const result: { countdown?: TournamentCountdown; warning?: string; error?: string } = await response.json();
      if (!response.ok || !result.countdown) throw new Error(result.error || "Could not publish countdown.");
      setItems((previous) => previous.map((item) => item.kind === kind ? result.countdown! : item));
      setDrafts((previous) => ({ ...previous, [kind]: draftFrom(result.countdown!) }));
      setNotice(result.warning || `${kind[0].toUpperCase() + kind.slice(1)} tournament countdown ${result.countdown.enabled ? "published" : "paused"} in Discord.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not publish countdown.");
    } finally { setWorking(null); }
  }

  return <section className="tournament-countdowns">
    <div className="section-head"><div><span className="eyebrow">PRIVATE COMMAND CENTER / TOURNAMENTS</span>
      <h2>Tournament countdowns</h2>
      <p>Set the next Daily, Weekly, and Monthly tournament windows. The Arcade bot posts one banner per schedule in the countdown channel.</p>
    </div><a className="countdown-channel-link" href={channelUrl} target="_blank" rel="noreferrer">Open countdown channel ↗</a></div>
    <p className="countdown-timezone">All times entered here use Asia/Manila (UTC+8). Discord shows each player their local start and end times, with a relative countdown that updates in the app.</p>
    {error && <div className="error banner" role="alert">{error} <button type="button" onClick={() => void refresh().catch((caught) => setError(caught instanceof Error ? caught.message : "Could not load countdowns."))}>Refresh</button></div>}
    {notice && <div className="notice" role="status">{notice}</div>}
    {!loaded ? <div className="loading">Loading tournament schedules…</div> : <div className="countdown-cards">
      {COUNTDOWN_KINDS.map((kind) => {
        const item = items.find((value) => value.kind === kind);
        const draft = drafts[kind];
        if (!item || !draft) return null;
        const state = countdownState(draft, now);
        const pending = Boolean(item.revision && item.publishedRevision !== item.revision);
        return <article className={`countdown-card countdown-${kind}`} key={kind}>
          <div className="countdown-preview">
            <span className="eyebrow">GOLDEN SPATULA / PRISMATIC TOUR</span>
            <h3>{kind.toUpperCase()}<small>TOURNAMENT</small></h3>
            <p>{draft.title || "Your next tournament"}</p>
            <div><span>{state.label}</span><strong aria-live="off">{state.value}</strong></div>
          </div>
          <form onSubmit={(event) => void send(kind, "save", event)}>
            <div className="countdown-card-head"><div><span className="eyebrow">SCHEDULE CONTROL</span>
              <h3>{kind[0].toUpperCase() + kind.slice(1)} tournament</h3></div>
              <span className={`countdown-sync ${pending ? "pending" : item.messageId ? "synced" : ""}`}>{pending ? "DISCORD SYNC PENDING" : item.messageId ? "POSTED" : "NOT POSTED"}</span>
            </div>
            <label>Tournament title<input value={draft.title} maxLength={80} placeholder={`${kind} tournament title`} onChange={(event) => update(kind, { title: event.target.value })} required /></label>
            <label>Short description<textarea value={draft.description} maxLength={500} rows={3} placeholder="What should players know before joining?" onChange={(event) => update(kind, { description: event.target.value })} /></label>
            <div className="countdown-date-fields"><label>Starts (PHT)<input type="datetime-local" value={draft.startsAt} onChange={(event) => update(kind, { startsAt: event.target.value })} required /></label>
              <label>Ends (PHT)<input type="datetime-local" value={draft.endsAt} onChange={(event) => update(kind, { endsAt: event.target.value })} required /></label></div>
            <label className="countdown-toggle"><input type="checkbox" checked={draft.enabled} onChange={(event) => update(kind, { enabled: event.target.checked })} /> Publish countdown to Discord</label>
            <div className="countdown-actions"><button className="primary" type="submit" disabled={Boolean(working)}>{working === kind ? "Saving…" : draft.enabled ? "Save & publish" : "Save & pause"}</button>
              {pending && <button type="button" disabled={Boolean(working)} onClick={() => void send(kind, "publish")}>Retry publish</button>}
              {item.messageId && <a href={`${channelUrl}/${item.messageId}`} target="_blank" rel="noreferrer">View Discord post ↗</a>}</div>
          </form>
        </article>;
      })}
    </div>}
  </section>;
}
