export const COUNTDOWN_CHANNEL_ID = "1585136571214991481";
export const COUNTDOWN_KINDS = ["daily", "weekly", "monthly"] as const;
export type CountdownKind = typeof COUNTDOWN_KINDS[number];
export type TournamentCountdown = {
  kind: CountdownKind;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  messageId: string;
  publishedRevision: string;
  revision: string;
  enabled: boolean;
  updatedAt: string;
};

export function emptyCountdown(kind: CountdownKind): TournamentCountdown {
  return { kind, title: "", description: "", startsAt: "", endsAt: "",
    messageId: "", publishedRevision: "", revision: "", enabled: false, updatedAt: "" };
}

export function countdownKind(value: unknown): value is CountdownKind {
  return COUNTDOWN_KINDS.some((kind) => kind === value);
}

export function validateCountdown(input: Pick<TournamentCountdown, "title" | "description" | "startsAt" | "endsAt" | "enabled">): string | null {
  if (typeof input.title !== "string" || input.title.length > 80 ||
    typeof input.description !== "string" || input.description.length > 500 ||
    typeof input.startsAt !== "string" || typeof input.endsAt !== "string" ||
    typeof input.enabled !== "boolean") return "Invalid tournament fields.";
  if (!input.enabled && !input.title && !input.startsAt && !input.endsAt) return null;
  if (input.title.trim().length < 2) return "Enter a tournament title (2–80 characters).";
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(input.startsAt) ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(input.endsAt)) return "Choose a start and end time.";
  const start = Date.parse(input.startsAt);
  const end = Date.parse(input.endsAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return "End time must follow start time.";
  if (end - start > 90 * 86_400_000) return "A tournament window must be 90 days or shorter.";
  if (end < Date.now() - 30 * 86_400_000 || start > Date.now() + 2 * 365 * 86_400_000) return "Choose a tournament within the supported date range.";
  return null;
}
