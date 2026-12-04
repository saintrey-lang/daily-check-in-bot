"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { type CommunityMetric, type CommunityReport } from "@/lib/community/core";

type SummaryResponse = {
  midweek: CommunityReport; weekly: CommunityReport; timeZone: string; today: string;
  offset: number; sheetUrl: string;
};

const number = (value: number | null) => value === null ? "—" : value.toLocaleString("en-US");
const dateLabel = (date: string) => new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
}).format(new Date(`${date}T00:00:00Z`));

function MetricCard({ title, metric, report, member = false }: {
  title: string; metric: CommunityMetric; report: CommunityReport; member?: boolean;
}) {
  const isMidweek = report.kind === "midweek";
  const estimated = member && (report.memberSource === "reconstructed" || report.lastMemberSource === "reconstructed");
  const display = (value: number | null, estimate = estimated) => estimate && value !== null ? `≈${number(value)}` : number(value);
  const result = metric.current === null || metric.target === null ? "—" :
    metric.current >= metric.target ? `${display(metric.current - metric.target)} above target` :
    `${display(metric.target - metric.current)} below target`;
  return <article className="community-card">
    <div className="community-card-head"><span className="eyebrow">{title.toUpperCase()}</span><span className="community-card-symbol">{member ? "✦" : <svg width="19" height="19" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 16 16 4M7 4h9v9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}</span></div>
    <div className="community-number">{display(metric.current, member && report.memberSource === "reconstructed")}</div>
    <p className="community-number-caption">{member ? `${report.memberSource === "historical" ? "Historical report" : report.memberSource === "reconstructed" ? "Reconstructed from member logs" : "Server members"} · ${dateLabel(report.end)}` : `Messages · ${dateLabel(report.start)}–${dateLabel(report.end)}`}</p>
    <dl className="community-lines">
      <div><dt>Current</dt><dd>{display(metric.current, member && report.memberSource === "reconstructed")}</dd></div>
      <div><dt>Last week</dt><dd>{display(metric.lastWeek, member && report.lastMemberSource === "reconstructed")}</dd></div>
      <div><dt>{member ? "+1% target" : "+3% target"}</dt><dd>{display(metric.target, member && report.lastMemberSource === "reconstructed")}</dd></div>
      <div className="community-gap"><dt>{isMidweek ? "Remaining gap (Thu–Sun)" : "Final target result"}</dt><dd>{isMidweek ? display(metric.remaining) : result}</dd></div>
    </dl>
    {metric.difference !== null && <p className="community-change">{metric.difference >= 0 ? "+" : ""}{display(metric.difference)} vs. last week
      {metric.changePercent !== null && ` · ${metric.changePercent >= 0 ? "+" : ""}${metric.changePercent.toFixed(1)}%`}</p>}
  </article>;
}

export default function CommunitySummaryDashboard() {
  const [mode, setMode] = useState<"midweek" | "weekly">("weekly");
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<SummaryResponse | null>(null);
  const [error, setError] = useState("");
  const [historicalRows, setHistoricalRows] = useState("");
  const [importing, setImporting] = useState(false);
  const [importNotice, setImportNotice] = useState("");
  const [importError, setImportError] = useState("");
  const initialized = useRef(false);

  const refresh = useCallback(async () => {
    const response = await fetch(`/api/community-summary?offset=${offset}`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not load community summary.");
    setData(result as SummaryResponse);
    setError("");
    if (!initialized.current) {
      initialized.current = true;
      const day = new Date(`${(result as SummaryResponse).today}T00:00:00Z`).getUTCDay();
      if (day >= 4) setMode("midweek");
    }
  }, [offset]);

  useEffect(() => {
    void refresh().catch((caught) => setError(caught instanceof Error ? caught.message : "Could not load community summary."));
    const timer = window.setInterval(() => { void refresh().catch(() => {}); }, 5 * 60_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function importHistory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setImporting(true); setImportError(""); setImportNotice("");
    try {
      const response = await fetch("/api/community-summary/history", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rows: historicalRows }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not import member totals.");
      setHistoricalRows("");
      setImportNotice(`${result.added} dated count${result.added === 1 ? "" : "s"} added${result.skipped ? `; ${result.skipped} existing date${result.skipped === 1 ? "" : "s"} kept` : ""}.`);
      await refresh();
    } catch (caught) { setImportError(caught instanceof Error ? caught.message : "Could not import member totals."); }
    finally { setImporting(false); }
  }

  const report = data?.[mode];
  return <section className="community-summary">
    <div className="section-head starplayer-heading"><div>
      <span className="eyebrow">WEEKLY COMMUNITY PERFORMANCE</span><h2>Community Summary</h2>
      <p>Two completed reporting windows, updated automatically from server activity and dated member snapshots.</p>
    </div>{data && <a className="sheet-link" href={data.sheetUrl} target="_blank" rel="noreferrer">Open tracking Sheet</a>}</div>
    <div className="community-toolbar">
      <div className="stats-period" role="group" aria-label="Community report type">
        <button type="button" aria-pressed={mode === "midweek"} onClick={() => setMode("midweek")}>Midweek · Mon–Wed</button>
        <button type="button" aria-pressed={mode === "weekly"} onClick={() => setMode("weekly")}>Whole week · Mon–Sun</button>
      </div>
      <div className="community-week-nav" role="group" aria-label="Report week">
        <button type="button" onClick={() => setOffset((value) => Math.min(156, value + 1))} disabled={offset >= 156}>← Previous week</button>
        <span>{offset ? `${offset} week${offset === 1 ? "" : "s"} back` : "Latest completed"}</span>
        <button type="button" onClick={() => setOffset((value) => Math.max(0, value - 1))} disabled={!offset}>Next week →</button>
      </div>
    </div>
    {error && <div className="error banner" role="alert">{error}</div>}
    {!report || !data ? <div className="loading">Loading community reports…</div> : <>
      <div className="community-period">
        <div><span className="eyebrow">{mode === "midweek" ? "MIDWEEK SNAPSHOT" : "WHOLE WEEK UPDATE"}</span>
          <h3>{dateLabel(report.start)} – {dateLabel(report.end)}</h3>
          <p>Compared with last week · {dateLabel(report.lastWeekStart)} – {dateLabel(report.lastWeekEnd)}</p></div>
        <span className="status-pill live"><span /> {data.timeZone}</span>
      </div>
      <div className="community-grid">
        <MetricCard title="Members" metric={report.members} report={report} member />
        <MetricCard title="Engagement" metric={report.engagement} report={report} />
      </div>
      {(!report.memberObservedAt || !report.lastMemberObservedAt) && <p className="community-info" role="status">
        Member comparisons need dated counts for the previous Sunday and this {mode === "midweek" ? "Wednesday" : "Sunday"}. For dates before tracking started, add them below from historical reports; message history alone cannot supply member totals.
      </p>}
      {(report.memberSource === "historical" || report.lastMemberSource === "historical") && <p className="community-info">Historical member figures were entered from dated reports. They are distinct from the worker’s near-midnight snapshots.</p>}
      {(report.memberSource === "reconstructed" || report.lastMemberSource === "reconstructed") && <p className="community-info" role="status">
        ≈ Member counts were reconstructed backwards from a current Discord count using the server’s join and leave logs. They are estimates: missed log events or timing differences can change historical totals, targets, and gaps. Verified dated counts can replace these estimates below.
      </p>}
      {!report.engagementTracked && <p className="community-info" role="status">Message comparisons will appear when activity data exists for both reporting periods.</p>}
      <details className="community-import"><summary>Add historical member totals</summary>
        <form onSubmit={(event) => { void importHistory(event); }}>
          <p>Use confirmed Discord server totals at the {data.timeZone} reporting close from a dated report or analytics export. One Wednesday or Sunday per line, for example <code>2026-11-22, 20987</code>. Confirmed totals replace reconstructed estimates; worker snapshots are kept.</p>
          <label className="field-label">Date and member count
            <textarea value={historicalRows} onChange={(event) => setHistoricalRows(event.target.value)} rows={4} placeholder={"YYYY-MM-DD, count\nYYYY-MM-DD, count"} required />
          </label>
          <button className="primary" type="submit" disabled={importing}>{importing ? "Importing…" : "Add dated totals"}</button>
          {importError && <p className="error" role="alert">{importError}</p>}
          {importNotice && <p className="notice" role="status">{importNotice}</p>}
        </form>
      </details>
      <p className="stats-note">Engagement counts all server messages, including bots, in channels tracked by the worker. Worker member totals are Discord’s approximate counts near midnight in {data.timeZone}; reconstructed member-log estimates and historical report entries are labeled. A date without sufficient data is shown as a dash. Historical message imports can update earlier engagement totals.</p>
    </>}
  </section>;
}
