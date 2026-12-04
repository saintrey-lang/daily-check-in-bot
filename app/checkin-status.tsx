"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { formatResetTime } from "@/lib/checkin/core";

type PublicStatus = {
  phase: "scheduled" | "live" | "ended" | "complete" | "not-started";
  currentDay: number | null; totalDays: number; startDate: string | null; date: string | null;
  timeZone: string; resetTime: string; channelId: string; guildId: string;
  todayCheckins: number; totalCheckins: number; uniquePlayers: number;
  milestones: Array<{ day: number; players: Array<{ id: string; name: string; date: string }> }>;
  messages: { today: number; sinceStart: number; available: boolean };
};

const phaseNames = { scheduled: "UPCOMING", live: "LIVE NOW", ended: "RUN ENDED", complete: "RUN COMPLETE", "not-started": "COMING SOON" };

export default function CheckinStatus() {
  const [data, setData] = useState<PublicStatus | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const response = await fetch("/api/checkin-public", { cache: "no-store" });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load check-in status.");
        if (alive) { setData(result); setError(""); }
      } catch (caught) { if (alive) setError(caught instanceof Error ? caught.message : "Could not load check-in status."); }
    }
    void load();
    const timer = window.setInterval(() => void load(), 60_000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);

  return <section className="public-checkin">
    <div className="section-head"><div><span className="eyebrow">GOLDEN SPATULA · DAILY CHECK-IN</span>
      <h2>Check-In Status</h2><p>Follow the current day, channel activity, and every milestone player.</p></div>
      {data && <a className="sheet-link" href={`https://discord.com/channels/${data.guildId}/${data.channelId}`} target="_blank" rel="noreferrer">Open check-in channel ↗</a>}
    </div>
    {error && <div className="error banner" role="alert">{error}</div>}
    {!data ? <div className="loading">Loading check-in progress…</div> : <>
      <div className="checkin-status-hero"><div className="checkin-status-copy"><span className="eyebrow">PRISMATIC TOUR · 15 DAY EVENT</span>
        <span className={`status-pill ${data.phase === "live" ? "live" : ""}`}><span /> {phaseNames[data.phase]}</span>
        <h3>{data.currentDay ? <>Day <em>{data.currentDay}</em> <small>/ {data.totalDays}</small></> : data.phase === "complete" ? "All 15 days complete" : data.phase === "scheduled" ? "Day 1 is coming" : "Check-in journey"}</h3>
        <p>{data.currentDay ? `Current day: ${data.date} · Next reset at ${formatResetTime(data.resetTime)} (${data.timeZone})` : data.startDate ? `Started ${data.startDate} · ${data.timeZone}` : "The next check-in run has not started."}</p>
        <div className="checkin-progress" role="progressbar" aria-valuemin={0} aria-valuemax={data.totalDays} aria-valuenow={data.currentDay ?? (data.phase === "complete" ? data.totalDays : 0)} aria-label="Event day progress">
          <span style={{ width: `${100 * (data.currentDay ?? (data.phase === "complete" ? data.totalDays : 0)) / data.totalDays}%` }} /></div>
        <div className="checkin-day-markers"><span>DAY 1</span><span>DAY 4</span><span>DAY 7</span><span>DAY 15</span></div>
      </div><div className="checkin-status-art"><Image src="/prismatic-checkin-poster.webp" alt="Prismatic Tour daily check-in event artwork" fill sizes="(max-width: 760px) 100vw, 40vw" /></div></div>
      <div className="checkin-status-stats">
        <div className="stat"><span className="eyebrow">CHECK-INS TODAY</span><b>{data.todayCheckins.toLocaleString()}</b><p>{data.totalCheckins.toLocaleString()} check-ins from {data.uniquePlayers.toLocaleString()} players this run</p></div>
        <div className="stat"><span className="eyebrow">CHANNEL MESSAGES TODAY</span><b>{data.messages.available ? data.messages.today.toLocaleString() : "—"}</b><p>All messages, including bot replies · {data.timeZone}</p></div>
        <div className="stat"><span className="eyebrow">CHANNEL MESSAGES SINCE DAY 1</span><b>{data.messages.available && data.startDate ? data.messages.sinceStart.toLocaleString() : "—"}</b><p>Calendar-day totals in the check-in channel</p></div>
      </div>
      <div className="section-head checkin-milestone-head"><div><span className="eyebrow">STREAK REWARDS</span><h2>Milestone players</h2>
        <p>Players who reached 4, 7, or 15 consecutive check-ins in this run.</p></div></div>
      <div className="checkin-milestones">{data.milestones.map(({ day, players }) => <article className="checkin-milestone-card" key={day}>
        <div className="checkin-milestone-title"><div><span className="eyebrow">STREAK MILESTONE</span><h3>Day {day}</h3></div><b>{players.length}<small> players</small></b></div>
        {players.length ? <ul>{players.map((player) => <li key={player.id}><span className="checkin-player-initial">{player.name.slice(0, 1).toUpperCase()}</span><span className="checkin-player-name">{player.name}</span><time>{player.date}</time></li>)}</ul>
          : <p className="checkin-milestone-empty">No players reached Day {day} yet.</p>}
      </article>)}</div>
    </>}
  </section>;
}
