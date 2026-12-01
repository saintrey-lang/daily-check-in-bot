"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
  const result = metric.current === null || metric.target === null ? "—" :
    metric.current >= metric.target ? `${number(metric.current - metric.target)} above target` :
    `${number(metric.target - metric.current)} below target`;
  return <article className="community-card">
    <div className="community-card-head"><span className="eyebrow">{title.toUpperCase()}</span><span className="community-card-symbol">{member ? "✦" : "↗"}</span></div>
    <div className="community-number">{number(metric.current)}</div>
    <p className="community-number-caption">{member ? `Server members at ${dateLabel(report.end)} close` : `Messages · ${dateLabel(report.start)}–${dateLabel(report.end)}`}</p>
    <dl className="community-lines">
      <div><dt>Current</dt><dd>{number(metric.current)}</dd></div>
      <div><dt>Last week</dt><dd>{number(metric.lastWeek)}</dd></div>
      <div><dt>{member ? "+1% target" : "+3% target"}</dt><dd>{number(metric.target)}</dd></div>
      <div className="community-gap"><dt>{isMidweek ? "Remaining gap (Thu–Sun)" : "Final target result"}</dt><dd>{isMidweek ? number(metric.remaining) : result}</dd></div>
    </dl>
    {metric.difference !== null && <p className="community-change">{metric.difference >= 0 ? "+" : ""}{number(metric.difference)} vs. last week
      {metric.changePercent !== null && ` · ${metric.changePercent >= 0 ? "+" : ""}${metric.changePercent.toFixed(1)}%`}</p>}
  </article>;
}

export default function CommunitySummaryDashboard() {
  const [mode, setMode] = useState<"midweek" | "weekly">("weekly");
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<SummaryResponse | null>(null);
  const [error, setError] = useState("");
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

  const report = data?.[mode];
  return <section className="community-summary">
    <div className="section-head starplayer-heading"><div>
      <span className="eyebrow">WEEKLY COMMUNITY PERFORMANCE</span><h2>Community Summary</h2>
      <p>Two completed reporting windows, updated automatically from server activity and dated member snapshots.</p>
    </div>{data && <a className="sheet-link" href={data.sheetUrl} target="_blank" rel="noreferrer">Open tracking Sheet ↗</a>}</div>
    <div className="community-toolbar">
      <div className="stats-period" role="group" aria-label="Community report type">
        <button type="button" aria-pressed={mode === "midweek"} onClick={() => setMode("midweek")}>Midweek · Mon–Wed</button>
        <button type="button" aria-pressed={mode === "weekly"} onClick={() => setMode("weekly")}>Whole week · Mon–Sun</button>
      </div>
      <div className="community-week-nav" role="group" aria-label="Report week">
        <button type="button" onClick={() => setOffset((value) => Math.min(52, value + 1))} disabled={offset >= 52}>← Previous week</button>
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
        Member comparisons will appear after the worker records closing counts for both Sundays{mode === "midweek" ? " and this Wednesday" : ""}. Earlier member totals cannot be reconstructed from message history.
      </p>}
      {!report.engagementTracked && <p className="community-info" role="status">Message comparisons will appear when activity data exists for both reporting periods.</p>}
      <p className="stats-note">Engagement counts all server messages, including bots, in channels tracked by the worker. Member totals are Discord’s approximate counts, recorded near midnight in {data.timeZone}. A missed snapshot is shown as a dash. Historical message imports can update earlier engagement totals.</p>
    </>}
  </section>;
}
