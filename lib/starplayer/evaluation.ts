import { todayInManila, type StarplayerRoleMember, type StarplayerSubmission } from "./core";

export type SubmissionReview = { submissionId: string; status: "approved" | "rejected"; note: string; reviewedAt: string };
export type ManualTaskCredit = { taskDate: string; count: number; note: string };
export type MonthlyVerification = {
  month: string; userId: string; additionalValidPosts: number; events: number;
  responsive: boolean; timely: boolean; notes: string; updatedAt: string;
  manualTasks: ManualTaskCredit[];
};
export type TierName = "Planet" | "Star" | "Dark Star";
export const TIER_RULES = [
  { name: "Planet" as const, posts: 150, events: 2, weeklyTasks: 2, monthlyTasks: 8, taskJoin: "or" as const,
    usd: 30, relics: 10, benefits: ["Exclusive Discord role"] },
  { name: "Star" as const, posts: 230, events: 2, weeklyTasks: 3, monthlyTasks: 12, taskJoin: "and" as const,
    usd: 60, relics: 15, benefits: ["Priority official event access", "Priority offline merchandise", "Battle Pass at new season", "Internal matches and rewards"] },
  { name: "Dark Star" as const, posts: 350, events: 2, weeklyTasks: 5, monthlyTasks: 20, taskJoin: "and" as const,
    usd: 150, relics: 20, benefits: ["Exclusive Discord role", "Planner interview opportunity", "Priority official event access", "Priority offline merchandise", "Battle Pass at new season", "Internal matches and rewards", "Discord channel moderator"] },
];

export type Evaluation = {
  userId: string; username: string; displayName: string; avatarUrl: string; hasSpRole: boolean;
  submitted: number; pending: number; rejected: number; approvedTasks: number; approvedSubmissionTasks: number;
  manualTaskCredits: number; approvedPostEntries: number;
  validPosts: number; verification: MonthlyVerification | null;
  weeks: Array<{ start: string; end: string; tasks: number }>;
  tier: TierName | null; nextTier: TierName | null; missing: string[];
};

export function validEvaluationMonth(value: string, now = new Date()): boolean {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return false;
  return value <= todayInManila(now).slice(0, 7);
}

export function validManualTaskCredits(value: unknown, month: string, today = todayInManila()): value is ManualTaskCredit[] {
  if (!Array.isArray(value) || value.length > 31) return false;
  let total = 0;
  return value.every((credit) => {
    if (!credit || typeof credit !== "object" || Array.isArray(credit)) return false;
    const item = credit as Record<string, unknown>;
    if (typeof item.taskDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(item.taskDate) ||
      !item.taskDate.startsWith(`${month}-`) || item.taskDate > today ||
      !Number.isFinite(Date.parse(`${item.taskDate}T00:00:00Z`)) ||
      new Date(`${item.taskDate}T00:00:00Z`).toISOString().slice(0, 10) !== item.taskDate ||
      typeof item.count !== "number" || !Number.isInteger(item.count) || item.count < 1 || item.count > 100 ||
      typeof item.note !== "string" || item.note.length > 200) return false;
    total += item.count;
    return total <= 1000;
  });
}

function fullWeeks(month: string): Array<{ start: string; end: string }> {
  const [year, number] = month.split("-").map(Number);
  const first = new Date(Date.UTC(year, number - 1, 1));
  const last = new Date(Date.UTC(year, number, 0));
  const monday = 1 + ((8 - first.getUTCDay()) % 7);
  const weeks: Array<{ start: string; end: string }> = [];
  for (let day = monday; day + 6 <= last.getUTCDate(); day += 7) {
    weeks.push({
      start: new Date(Date.UTC(year, number - 1, day)).toISOString().slice(0, 10),
      end: new Date(Date.UTC(year, number - 1, day + 6)).toISOString().slice(0, 10),
    });
  }
  return weeks;
}

function missingFor(rule: (typeof TIER_RULES)[number], result: Pick<Evaluation, "validPosts" | "approvedTasks" | "weeks" | "verification">): string[] {
  const missing: string[] = [];
  if (result.validPosts < rule.posts) missing.push(`${rule.posts - result.validPosts} more valid comments/posts`);
  if ((result.verification?.events ?? 0) < rule.events) missing.push(`${rule.events - (result.verification?.events ?? 0)} more event participations`);
  if (!result.verification?.responsive) missing.push("Confirm responses and feedback to official requests");
  if (rule.name === "Dark Star" && !result.verification?.timely) missing.push("Confirm timely completion and topic promotion");
  const shortWeeks = result.weeks.filter((week) => week.tasks < rule.weeklyTasks);
  const weeklyMet = shortWeeks.length === 0;
  const monthlyMet = result.approvedTasks >= rule.monthlyTasks;
  if (rule.taskJoin === "or") {
    if (!weeklyMet && !monthlyMet) missing.push(`Complete ${rule.weeklyTasks} approved tasks in every full week or ${rule.monthlyTasks} in the month`);
  } else {
    if (!monthlyMet) missing.push(`${rule.monthlyTasks - result.approvedTasks} more approved monthly tasks`);
    if (!weeklyMet) missing.push(`${shortWeeks.length} full ${shortWeeks.length === 1 ? "week" : "weeks"} below ${rule.weeklyTasks} approved tasks`);
  }
  return missing;
}

/** Engagement and Others are individual comment/post evidence, not official task completions. */
export function evaluateStarplayers(month: string, submissions: StarplayerSubmission[], reviews: SubmissionReview[],
  verifications: MonthlyVerification[], members: StarplayerRoleMember[]): Evaluation[] {
  if (!validEvaluationMonth(month)) throw new Error("Invalid evaluation month.");
  const reviewById = new Map(reviews.map((review) => [review.submissionId, review]));
  const verificationByUser = new Map(verifications.filter((item) => item.month === month).map((item) => [item.userId, item]));
  const roleByUser = new Map(members.map((member) => [member.userId, member]));
  const monthEntries = submissions.filter((entry) => entry.taskDate.startsWith(`${month}-`));
  const users = new Set([...roleByUser.keys(), ...monthEntries.map((entry) => entry.userId), ...verificationByUser.keys()]);
  const weekRanges = fullWeeks(month);

  return [...users].map((userId) => {
    const entries = monthEntries.filter((entry) => entry.userId === userId);
    const member = roleByUser.get(userId);
    const latest = [...entries].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0];
    const approved = entries.filter((entry) => reviewById.get(entry.id)?.status === "approved");
    const pending = entries.filter((entry) => !reviewById.has(entry.id)).length;
    const rejected = entries.filter((entry) => reviewById.get(entry.id)?.status === "rejected").length;
    const taskKeys = new Set<string>();
    const tasks = approved.filter((entry) => {
      if (!(["strategy-tips", "version-discussion"] as string[]).includes(entry.category) || !entry.taskTitle.trim()) return false;
      const key = `${entry.taskDate}:${entry.taskTitle.trim().toLowerCase().replace(/\s+/g, " ")}`;
      if (taskKeys.has(key)) return false;
      taskKeys.add(key);
      return true;
    });
    const postKeys = new Set<string>();
    const postEntries = approved.filter((entry) => {
      if (entry.category !== "engagement" && entry.category !== "others") return false;
      const key = entry.link.trim().toLowerCase() || entry.messageId || entry.id;
      if (postKeys.has(key)) return false;
      postKeys.add(key);
      return true;
    });
    const verification = verificationByUser.get(userId) ?? null;
    const manualTasks = verification?.manualTasks ?? [];
    const manualTaskCredits = manualTasks.reduce((total, item) => total + item.count, 0);
    const result: Evaluation = {
      userId, username: member?.username || latest?.username || "", displayName: member?.displayName || latest?.displayName || latest?.username || userId,
      avatarUrl: member?.avatarUrl || "", hasSpRole: Boolean(member),
      submitted: entries.length, pending, rejected, approvedTasks: tasks.length + manualTaskCredits,
      approvedSubmissionTasks: tasks.length, manualTaskCredits, approvedPostEntries: postEntries.length,
      validPosts: postEntries.length + (verification?.additionalValidPosts ?? 0), verification,
      weeks: weekRanges.map((week) => ({ ...week, tasks: tasks.filter((task) => task.taskDate >= week.start && task.taskDate <= week.end).length +
        manualTasks.filter((item) => item.taskDate >= week.start && item.taskDate <= week.end).reduce((total, item) => total + item.count, 0) })),
      tier: null, nextTier: null, missing: [],
    };
    for (const rule of TIER_RULES) if (missingFor(rule, result).length === 0) result.tier = rule.name;
    const next = TIER_RULES.find((rule) => !result.tier || TIER_RULES.findIndex((item) => item.name === rule.name) > TIER_RULES.findIndex((item) => item.name === result.tier));
    result.nextTier = next?.name ?? null;
    result.missing = next ? missingFor(next, result) : [];
    return result;
  }).sort((a, b) => TIER_RULES.findIndex((tier) => tier.name === b.tier) - TIER_RULES.findIndex((tier) => tier.name === a.tier) ||
    b.approvedTasks - a.approvedTasks || b.validPosts - a.validPosts || b.pending - a.pending ||
    b.submitted - a.submitted || a.displayName.localeCompare(b.displayName));
}
