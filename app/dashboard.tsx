"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { formatResetTime, localDateAt, type CheckinConfig, type CheckinWindow, type EmbedTemplate } from "@/lib/checkin/core";
import StarplayerDashboard from "./starplayer-dashboard";
import StarplayerEvaluation from "./starplayer-evaluation";
import TournamentCountdowns from "./tournament-countdowns";
import ServerStatsDashboard from "./server-stats-dashboard";
import StaffCornerDashboard from "./staff-corner-dashboard";
import ChannelChecklistDashboard from "./channel-checklist-dashboard";
import CommunitySummaryDashboard from "./community-summary-dashboard";
import CheckinStatus from "./checkin-status";
import CommunityGames from "./community-games";

type DashboardTab = "starplayer" | "checkin-status" | "community-games" | "admin";
type AdminTab = "starplayer" | "evaluation" | "tournaments" | "checkin" | "staff" | "stats" | "channels" | "community";
const adminSections: Array<{ id: AdminTab; label: string }> = [
  { id: "starplayer", label: "STARPLAYER SUMMARY" }, { id: "evaluation", label: "SP EVALUATION" },
  { id: "tournaments", label: "TOURNAMENT COUNTDOWN" },
  { id: "checkin", label: "DAILY CHECK-IN" }, { id: "staff", label: "STAFF CORNER" },
  { id: "stats", label: "SERVER STATS" }, { id: "channels", label: "CHANNEL CHECK-LIST" },
  { id: "community", label: "COMMUNITY SUMMARY" },
];

type Status = {
  config: CheckinConfig; window: CheckinWindow | null;
  prompt: { messageId: string; revision: string } | null;
  today: number; total: number;
  resetTimeToday: string; pendingTimeChangeDate: string | null;
};
type Editor = { title: string; description: string; color: string; assetId: string | null; remove: boolean };

function preview(content: string, status: Status, code: string, resetTime: string) {
  const day = status.window?.day ?? 1;
  const values: Record<string, string> = {
    day: String(day), code, daysLeft: String(15 - day),
    streak: "1", milestone: "4", timezone: status.config.timeZone, resetTime: formatResetTime(resetTime),
  };
  return content.replace(/\{(day|code|daysLeft|streak|milestone|timezone|resetTime)\}/g, (_, key: string) => values[key]);
}

function EmbedEditor({ label, prefix, value, onChange, status, code, resetTime }: {
  label: string; prefix: "prompt" | "success"; value: Editor;
  onChange: (editor: Editor) => void; status: Status; code: string; resetTime: string;
}) {
  const file = useRef<HTMLInputElement>(null);
  const set = (field: keyof Editor, next: string | boolean) => onChange({ ...value, [field]: next });
  return <article className="editor-card">
    <div className="editor-head"><div><span className="eyebrow">{prefix === "prompt" ? "POSTED BY THE BOT" : "SENT TO EACH PLAYER"}</span><h3>{label}</h3></div><span className="editor-icon">{prefix === "prompt" ? "✦" : "✓"}</span></div>
    <div className="editor-fields">
      <label className="field-label">Embed title
        <input name={`${prefix}Title`} value={value.title} maxLength={256} onChange={(event) => set("title", event.target.value)} required />
      </label>
      <label className="field-label">Embed message
        <textarea name={`${prefix}Description`} value={value.description} maxLength={3500} rows={5} onChange={(event) => set("description", event.target.value)} required />
      </label>
      <div className="two-cols">
        <label className="field-label">Accent color
          <input name={`${prefix}Color`} type="color" value={value.color} onChange={(event) => set("color", event.target.value)} />
        </label>
        <label className="field-label">Attach a file <span className="muted">(up to 1 MB)</span>
          <input ref={file} name={`${prefix}File`} type="file" accept="image/png,image/jpeg,image/gif,image/webp,application/pdf" onChange={() => set("remove", false)} />
        </label>
      </div>
      <input type="hidden" name={`${prefix}Remove`} value={value.remove ? "true" : "false"} />
      {value.assetId && !value.remove && <div className="asset-line">
        <a href={`/api/asset/${value.assetId}`} target="_blank" rel="noreferrer">View attached file</a>
        <button type="button" className="text-button" onClick={() => { if (file.current) file.current.value = ""; set("remove", true); }}>Remove</button>
      </div>}
      <p className="hint">Use <code>{"{day}"}</code>, <code>{"{code}"}</code>, <code>{"{daysLeft}"}</code>, <code>{"{streak}"}</code>, <code>{"{resetTime}"}</code>, and <code>{"{timezone}"}</code> to insert live values.</p>
    </div>
    <div className="preview-wrap"><span className="eyebrow">LIVE PREVIEW</span><div className="discord-preview" style={{ borderLeftColor: value.color }}>
      <strong>{preview(value.title, status, code, resetTime)}</strong>
      <p>{preview(value.description, status, code, resetTime)}</p>
      {prefix === "prompt" && <small>DAILY CODE · {code}</small>}
      {prefix === "success" && <small>Day {status.window?.day ?? 1}/15 · milestone at 4, 7 and 15</small>}
    </div></div>
  </article>;
}

export default function Dashboard() {
  const [tab, setTab] = useState<DashboardTab>("starplayer");
  const [adminTab, setAdminTab] = useState<AdminTab>("starplayer");
  const [adminSession, setAdminSession] = useState<"loading" | "anonymous" | "authenticated">("loading");
  const [adminUsername, setAdminUsername] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminError, setAdminError] = useState("");
  const [adminWorking, setAdminWorking] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const [prompt, setPrompt] = useState<Editor | null>(null);
  const [success, setSuccess] = useState<Editor | null>(null);
  const [timeZone, setTimeZone] = useState("");
  const [resetTime, setResetTime] = useState("08:00");
  const [codes, setCodes] = useState<string[]>([]);
  const [scheduledDate, setScheduledDate] = useState("");
  const [notification, setNotification] = useState("");
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const initialized = useRef(false);

  const refresh = useCallback(async (reset = false) => {
    const response = await fetch("/api/status", { cache: "no-store" });
    const data = await response.json();
    if (response.status === 401) { setAdminSession("anonymous"); setStatus(null); initialized.current = false; }
    if (!response.ok) throw new Error(data.error || "Could not load dashboard.");
    setStatus(data as Status);
    if (!initialized.current || reset) {
      const config = (data as Status).config;
      const editor = (value: EmbedTemplate): Editor => ({ ...value, remove: false });
      setPrompt(editor(config.prompt)); setSuccess(editor(config.success));
      setTimeZone(config.timeZone); setResetTime(config.resetTime); setCodes(config.codes);
      initialized.current = true;
    }
  }, []);

  useEffect(() => {
    if (tab !== "admin" || adminTab !== "checkin" || adminSession !== "authenticated") return;
    void refresh().catch((caught) => setError(caught instanceof Error ? caught.message : "Could not load dashboard."));
    const timer = window.setInterval(() => { void refresh().catch(() => {}); }, 60_000);
    return () => window.clearInterval(timer);
  }, [refresh, tab, adminTab, adminSession]);

  useEffect(() => {
    let alive = true;
    void fetch("/api/admin/session", { cache: "no-store" }).then((response) => response.json())
      .then((result) => { if (alive) setAdminSession(result.authenticated ? "authenticated" : "anonymous"); })
      .catch(() => { if (alive) setAdminSession("anonymous"); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const fromHash = () => {
      const hash = window.location.hash;
      if (hash === "#checkin-status") setTab("checkin-status");
      else if (hash === "#community-games") setTab("community-games");
      else if (hash === "#admin" || ["#starplayer-summary", "#sp-evaluation", "#tournament-countdown", "#daily-check-in", "#staff-corner", "#server-stats", "#channel-checklist", "#community-summary"].includes(hash)) {
        setTab("admin");
        setAdminTab(hash === "#sp-evaluation" ? "evaluation" : hash === "#tournament-countdown" ? "tournaments" : hash === "#daily-check-in" ? "checkin" : hash === "#staff-corner" ? "staff" : hash === "#server-stats" ? "stats" : hash === "#channel-checklist" ? "channels" : hash === "#community-summary" ? "community" : "starplayer");
      } else setTab("starplayer");
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);

  function selectTab(next: DashboardTab) {
    setTab(next);
    window.history.replaceState(null, "", next === "starplayer" ? "#starplayer" : next === "checkin-status" ? "#checkin-status" : next === "community-games" ? "#community-games" : "#admin");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setAdminWorking(true); setAdminError("");
    try {
      const response = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: adminUsername.trim(), password: adminPassword }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Admin sign-in failed.");
      setAdminSession("authenticated"); setAdminPassword("");
    } catch (caught) { setAdminError(caught instanceof Error ? caught.message : "Admin sign-in failed."); }
    finally { setAdminWorking(false); }
  }

  async function signOut() {
    setAdminError("");
    try {
      const response = await fetch("/api/admin/logout", { method: "POST" });
      if (!response.ok) throw new Error("Could not sign out. Please try again.");
      setAdminSession("anonymous"); setStatus(null); initialized.current = false;
      selectTab("starplayer");
    } catch (caught) { setAdminError(caught instanceof Error ? caught.message : "Could not sign out."); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setWorking(true); setError(""); setNotification("");
    try {
      const body = new FormData(event.currentTarget);
      const changedTime = resetTime !== status?.config.resetTime;
      const response = await fetch("/api/settings", { method: "POST", body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Save failed.");
      if (form.current) form.current.reset();
      await refresh(true);
      setNotification(changedTime && active
        ? "Changes saved. The new reset time begins on the next local day; the bot will update today's code and announcement when it syncs."
        : "Codes, reset time, and embeds saved. The bot will update today's announcement when it syncs.");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Save failed."); }
    finally { setWorking(false); }
  }

  async function start() {
    setWorking(true); setError(""); setNotification("");
    try {
      const response = await fetch("/api/start", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision: status?.config.revision }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Start failed.");
      await refresh(true);
      setNotification(`Day 1 started. The bot will post the ${result.code ?? codes[0]} code in the channel shortly.`);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Start failed."); }
    finally { setWorking(false); }
  }


  async function saveTodayCode() {
    if (!status?.window) return;
    const code = codes[status.window.day - 1]?.trim().toUpperCase();
    setWorking(true); setError(""); setNotification("");
    try {
      const response = await fetch("/api/code", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision: status.config.revision, day: status.window.day, code }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save today's code.");
      await refresh();
      setNotification(`Day ${result.day} code saved as ${result.code}. The bot will update today's Discord announcement shortly.`);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not save today's code."); }
    finally { setWorking(false); }
  }

  async function endRun() {
    if (!status || (!status.window && !scheduled)) return;
    const label = scheduled ? "scheduled" : "current";
    if (!window.confirm(`End the ${label} check-in run? New check-ins will stop when the bot syncs. The ${status.total} recorded check-ins will remain in the Sheet.`)) return;
    setWorking(true); setError(""); setNotification("");
    try {
      const response = await fetch("/api/end", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision: status.config.revision }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not end the run.");
      await refresh(true);
      setNotification("Run ended. Recorded check-ins remain in the Sheet; the bot will close the current announcement shortly.");
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not end the run."); }
    finally { setWorking(false); }
  }

  async function resetDayOne(date?: string) {
    if (!status) return;
    if (status.total > 0 && !window.confirm(`Start a new run? The ${status.total} check-ins from this run will remain in the Sheet, but the dashboard and bot will track the new run.`)) return;
    setWorking(true); setError(""); setNotification("");
    try {
      const response = await fetch("/api/reset", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision: status.config.revision, ...(date ? { scheduledDate: date } : {}) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not reset Day 1.");
      setScheduledDate("");
      await refresh(true);
      setNotification(date
        ? `Day 1 is scheduled for ${date} at ${formatResetTime(status.config.resetTime)} (${status.config.timeZone}). The bot will post its code when it starts.`
        : `Day 1 is live for today. The bot will post the ${result.code} code shortly.`);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Could not reset Day 1."); }
    finally { setWorking(false); }
  }

  const active = Boolean(status?.window);
  const ended = Boolean(status?.config.endedAt);
  const scheduled = Boolean(!ended && status?.config.startedAt && Date.parse(status.config.startedAt) > Date.now());
  const phase = ended ? "ENDED" : !status?.config.startedAt ? "DRAFT" : scheduled ? "SCHEDULED" : active ? status?.prompt ? "LIVE" : "WAITING FOR BOT" : "COMPLETE";
  const draftCode = codes[(status?.window?.day ?? 1) - 1] ?? status?.window?.code ?? "";
  const pendingCode = Boolean(status?.window && draftCode !== status.window.code);
  const unsavedCodes = Boolean(status && codes.some((code, index) => code.trim().toUpperCase() !== status.config.codes[index]));
  const adminActive = tab === "admin" && adminSession === "authenticated";
  return <div className="shell">
    <header className="topbar">
      <div className="brand"><span className="brand-mark" aria-hidden="true">✦</span><div><b>GOLDEN SPATULA</b><small>PRISMATIC TOUR</small></div></div>
      <div className="dashboard-tabs" role="tablist" aria-label="Dashboard sections">
        <button id="starplayer-tab" type="button" role="tab" aria-controls="starplayer-panel" aria-selected={tab === "starplayer"} tabIndex={tab === "starplayer" ? 0 : -1} onClick={() => selectTab("starplayer")}>SP CORNER</button>
        <span className="tab-divider" aria-hidden="true">|</span>
        <button id="checkin-status-tab" type="button" role="tab" aria-controls="checkin-status-panel" aria-selected={tab === "checkin-status"} tabIndex={tab === "checkin-status" ? 0 : -1} onClick={() => selectTab("checkin-status")}>DAILY CHECK-IN STATUS</button>
        <span className="tab-divider" aria-hidden="true">|</span>
        <button id="community-games-tab" type="button" role="tab" aria-controls="community-games-panel" aria-selected={tab === "community-games"} tabIndex={tab === "community-games" ? 0 : -1} onClick={() => selectTab("community-games")}>COMMUNITY GAMES</button>
        {adminSession === "authenticated" && <><span className="tab-divider" aria-hidden="true">|</span>
          <button id="admin-tab" type="button" role="tab" aria-controls="admin-panel" aria-selected={tab === "admin"} tabIndex={tab === "admin" ? 0 : -1} onClick={() => selectTab("admin")}>ADMIN PANEL</button></>}
      </div>
      <div className="topbar-right">{adminSession === "authenticated" ? <button type="button" className="admin-utility" onClick={() => void signOut()}>SIGN OUT</button> : <button type="button" className="admin-utility" onClick={() => selectTab("admin")}>ADMIN SIGN-IN</button>}<span className="avatar">GS</span></div>
    </header>
    <main className="content">
      <div className="campaign-hero">
        <Image className="campaign-art" src="/prismatic-tour-cover.webp" alt="Golden Spatula Prismatic Tour artwork featuring the campaign characters" fill priority sizes="100vw" />
        <span className="hero-fade" aria-hidden="true" />
        <div className="hero-caption" aria-hidden="true"><span>GOLDEN SPATULA <i /> PRISMATIC TOUR</span><span>CAMPAIGN COMMAND CENTER</span></div>
      </div>
      <div className="content-inner">
        <section id="starplayer-panel" role="tabpanel" aria-labelledby="starplayer-tab" hidden={tab !== "starplayer"}>{tab === "starplayer" && <StarplayerDashboard />}</section>
        <section id="checkin-status-panel" role="tabpanel" aria-labelledby="checkin-status-tab" hidden={tab !== "checkin-status"}>{tab === "checkin-status" && <CheckinStatus />}</section>
        <section id="community-games-panel" role="tabpanel" aria-labelledby="community-games-tab" hidden={tab !== "community-games"}>{tab === "community-games" && <CommunityGames />}</section>
        <section id="admin-panel" role="tabpanel" aria-labelledby="admin-tab" hidden={tab !== "admin"}>
          {tab === "admin" && (adminSession === "loading" ? <div className="loading">Checking admin session…</div> : adminSession === "anonymous" ?
            <section className="admin-signin"><div><span className="eyebrow">PRIVATE COMMAND CENTER</span><h2>Admin Panel</h2><p>Sign in to manage the check-in event and view staff, server, channel, and community reports.</p></div>
              <form onSubmit={(event) => void signIn(event)}><label>Username<input autoComplete="username" value={adminUsername} onChange={(event) => setAdminUsername(event.target.value)} required /></label>
                <label>Password<input type="password" autoComplete="current-password" value={adminPassword} onChange={(event) => setAdminPassword(event.target.value)} required /></label>
                {adminError && <p className="error" role="alert">{adminError}</p>}
                <button type="submit" className="primary" disabled={adminWorking}>{adminWorking ? "Signing in…" : "Sign in"}</button></form></section>
            : <><div className="section-head admin-heading"><div><span className="eyebrow">PRIVATE COMMAND CENTER</span><h2>Admin Panel</h2><p>Manage your event and review the community dashboards.</p></div></div>
              {adminError && <div className="error banner" role="alert">{adminError}</div>}
              <div className="admin-sections" role="tablist" aria-label="Admin sections">{adminSections.map((section) => <button type="button" key={section.id} role="tab" aria-selected={adminTab === section.id}
                onClick={() => { setAdminTab(section.id); window.history.replaceState(null, "", section.id === "starplayer" ? "#starplayer-summary" : section.id === "evaluation" ? "#sp-evaluation" : section.id === "tournaments" ? "#tournament-countdown" : section.id === "checkin" ? "#daily-check-in" : section.id === "staff" ? "#staff-corner" : section.id === "stats" ? "#server-stats" : section.id === "channels" ? "#channel-checklist" : "#community-summary"); }}>{section.label}</button>)}</div>
            </>)}
        </section>
        {adminActive && adminTab === "starplayer" && <section id="starplayer-summary-panel" aria-label="Starplayer Summary"><StarplayerDashboard adminSummary /></section>}
        {adminActive && adminTab === "evaluation" && <section id="sp-evaluation-panel" aria-label="SP Evaluation"><StarplayerEvaluation /></section>}
        {adminActive && adminTab === "tournaments" && <section id="tournament-countdown-panel" aria-label="Tournament countdowns"><TournamentCountdowns /></section>}
        {adminActive && adminTab === "checkin" && <section id="checkin-panel" aria-label="Daily check-in controls">
        <nav className="section-nav" aria-label="Daily check-in sections"><a href="#overview">Overview</a><a href="#messages">Embed messages</a><a href="#schedule">Codes & time</a>{status && <a href={`https://docs.google.com/spreadsheets/d/${status.config.sheetId}/edit`} target="_blank" rel="noreferrer">Check-in Sheet</a>}</nav>
        <section className="intro" id="overview">
          <div className="intro-copy"><span className="eyebrow">PRISMATIC TOUR / EVENT CONTROL</span><div className="intro-row"><div><h1>Prismatic <em>Check-In</em><span> ✦</span></h1><p>Shape the message. Set the code. Let the streak begin.</p></div><span className={`status-pill ${phase === "LIVE" ? "live" : ""}`}><span /> {phase}</span></div></div>
          <div className="intro-art"><Image src="/prismatic-checkin-poster.webp" alt="Prismatic Check-In event artwork and fifteen day rewards" fill sizes="(max-width: 760px) 100vw, 42vw" /></div>
        </section>
        {notification && <div className="notice" role="status">{notification}</div>}
        {error && <div className="error banner" role="alert">{error}</div>}
        {!status || !prompt || !success ? <div className="loading">Loading your check-in workspace…</div> : <>
          <section className="stats-grid">
            <div className="stat"><span className="eyebrow">CURRENT DAY</span><b>{status.window ? String(status.window.day).padStart(2, "0") : "—"} <small>/ 15</small></b><p>Reset today: {formatResetTime(status.resetTimeToday)} · {status.config.timeZone}</p>{status.pendingTimeChangeDate && <p>New time begins {status.pendingTimeChangeDate}</p>}</div>
            <div className="stat"><span className="eyebrow">TODAY'S CODE</span><b className="code-stat">{status.window?.code ?? "—"}</b>
              <p>{status.window ? `Active Day ${status.window.day} · ${status.window.date} (${status.config.timeZone})` : ended ? "Run ended · no active code" : scheduled ? "Day 1 has not started yet" : "No active code"}</p>
              {status.window && <form className="quick-code" onSubmit={(event) => { event.preventDefault(); void saveTodayCode(); }}>
                <label className="field-label">Change today's code
                  <input aria-label="Change today's code" value={draftCode} maxLength={32} pattern="[A-Za-z0-9_-]{2,32}" onChange={(event) => setCodes((previous) => previous.map((value, index) => index === status.window!.day - 1 ? event.target.value.toUpperCase() : value))} required />
                </label>
                <button type="submit" disabled={working || !pendingCode || !/^[A-Z0-9_-]{2,32}$/.test(draftCode)}>{working ? "Saving…" : "Save code"}</button>
              </form>}
              {pendingCode && <p>Unsaved code · the bot still accepts {status.window?.code} until saved.</p>}
            </div>
            <div className="stat"><span className="eyebrow">CHECK-INS TODAY</span><b>{status.today}</b><p>{status.total} recorded for this run</p></div>
          </section>
          <section className="launch"><div><span className="eyebrow">EVENT SCHEDULE</span><h2>{ended ? "This run has ended" : scheduled ? "Day 1 is scheduled" : active ? "Your check-in is running" : phase === "COMPLETE" ? "This run is complete" : "Ready when you are"}</h2><p>{ended ? "No new check-ins are accepted for this run. Earlier check-ins remain in the Sheet." : scheduled ? `Day 1 begins ${status.config.startDate} at ${formatResetTime(status.config.resetTime)} (${status.config.timeZone}).` : active ? status.prompt ? "The daily code is live in Discord." : "The event is open; waiting for the bot to post today's code." : `Press Start to post Day 1 with ${status.config.codes[0]}. Each following day begins at ${formatResetTime(status.config.resetTime)} in ${status.config.timeZone}.`}</p>
            <div className="details"><span><a href="#schedule">Edit codes & time</a></span><span>Discord channel <strong>#{status.config.channelId}</strong></span><span>Sheet <a href={`https://docs.google.com/spreadsheets/d/${status.config.sheetId}/edit`} target="_blank" rel="noreferrer">Open tracking Sheet</a></span></div></div>
            {(active || scheduled) && <button type="button" className="primary end-button" disabled={working} onClick={() => void endRun()}>{working ? "Working…" : "End current run"}</button>}
            {!active && !scheduled && <div><button type="button" className="primary start-button" disabled={working || unsavedCodes} onClick={start}>{working ? "Working…" : status.config.startedAt ? "Start a new run" : "Start Day 1"}</button>{unsavedCodes && <p role="status">Save code changes below before starting.</p>}</div>}
          </section>
          <section className="day-one-controls" aria-label="Reset or schedule Day 1">
            <div><span className="eyebrow">DAY 1 CONTROL</span><h3>Reset or schedule Day 1</h3><p>Starting a new run keeps earlier check-ins in the Sheet. The bot will close the current announcement and post the new Day 1 code when the run starts.</p></div>
            <div className="day-one-actions">
              <button type="button" className="primary start-button" disabled={working || unsavedCodes} onClick={() => void resetDayOne()}>{working ? "Working…" : "Reset to Day 1 now"}</button>
              <label className="field-label">Schedule Day 1 date · {status.config.timeZone}
                <input type="date" value={scheduledDate} min={localDateAt(new Date(), status.config.timeZone)} onChange={(event) => setScheduledDate(event.target.value)} />
              </label>
              <button type="button" className="primary" disabled={working || unsavedCodes || !scheduledDate} onClick={() => void resetDayOne(scheduledDate)}>Schedule at {formatResetTime(status.config.resetTime)}</button>
              {unsavedCodes && <p role="status">Save code changes below before resetting or scheduling.</p>}
            </div>
          </section>
          <section className="section-head" id="messages"><div><span className="eyebrow">MESSAGE BUILDER</span><h2>Make every check-in feel like a win.</h2><p>Customize the daily announcement and the player's verified reply. Attach an image or PDF to either message.</p></div></section>
          <form ref={form} onSubmit={save}>
            <input type="hidden" name="revision" value={status.config.revision} />
            <div className="editors"><EmbedEditor label="Daily announcement" prefix="prompt" value={prompt} onChange={setPrompt} status={status} code={draftCode} resetTime={resetTime} /><EmbedEditor label="Verified reply" prefix="success" value={success} onChange={setSuccess} status={status} code={draftCode} resetTime={resetTime} /></div>
            <section className="schedule-card" id="schedule"><div><span className="eyebrow">DAILY RESET</span><h3>Codes & time</h3><p>Set a code for each day and choose when the next day begins. Day 1 starts immediately when you press Start.</p><p>Today's code can change during a run. Reset time changes take effect on the next local calendar day. The timezone stays fixed until the run ends.</p></div><div className="schedule-fields">
              <div className="schedule-time-fields"><label className="field-label">Timezone<input name="timeZone" value={timeZone} onChange={(event) => setTimeZone(event.target.value)} required readOnly={active} /></label><label className="field-label">Daily reset time<input name="resetTime" type="time" value={resetTime} onChange={(event) => setResetTime(event.target.value)} required /></label></div>
              <span className="eyebrow">CODE FOR EACH DAY</span>
              <div className="codes-grid">{codes.map((code, index) => <label className={`field-label code-field ${status.window?.day === index + 1 ? "current-code" : ""}`} key={index}>Day {index + 1}{status.window?.day === index + 1 ? " · Today" : ""}<input name="codes" value={code} maxLength={32} pattern="[A-Za-z0-9_-]{2,32}" onChange={(event) => setCodes((previous) => previous.map((value, position) => position === index ? event.target.value.toUpperCase() : value))} required /></label>)}</div>
            </div></section>
            <div className="save-bar"><span>Changes to the current announcement sync when the bot is connected.</span><button className="primary" disabled={working}>{working ? "Saving…" : "Save changes"}</button></div>
          </form>
        </>}
        </section>}
        {adminActive && adminTab === "staff" && <section id="staff-panel" aria-label="Staff Corner"><StaffCornerDashboard /></section>}
        {adminActive && adminTab === "stats" && <section id="stats-panel" aria-label="Server Stats"><ServerStatsDashboard /></section>}
        {adminActive && adminTab === "channels" && <section id="channels-panel" aria-label="Channel Check-list"><ChannelChecklistDashboard /></section>}
        {adminActive && adminTab === "community" && <section id="community-panel" aria-label="Community Summary"><CommunitySummaryDashboard /></section>}
      </div>
    </main>
  </div>;
}

