type CaptionInput = { kind: "daily" | "weekly" | "monthly"; startsAt: string; endsAt: string; enabled: boolean };

function remaining(target: number, now: number): string {
  const seconds = Math.max(0, Math.ceil((target - now) / 1000));
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor(seconds % 86_400 / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  const rest = seconds % 60;
  return `${days}d ${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m ${String(rest).padStart(2, "0")}s`;
}

export function tournamentCountdownCaption(item: CaptionInput, now = Date.now()): string {
  const label = `**${item.kind.toUpperCase()} TOURNAMENT**`;
  if (!item.enabled) return `⏸️ ${label} · Countdown paused`;
  const start = Date.parse(item.startsAt);
  const end = Date.parse(item.endsAt);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return `⏳ ${label} · Schedule pending`;
  if (now < start) return `⏳ ${label} · Starts in **${remaining(start, now)}**`;
  if (now < end) return `🟢 ${label} · LIVE · Ends in **${remaining(end, now)}**`;
  return `🏁 ${label} · Tournament ended`;
}
