import { requireAdmin } from "@/lib/admin/auth";
import { todayInManila } from "@/lib/starplayer/core";
import { evaluateStarplayers, validEvaluationMonth, validManualTaskCredits, type MonthlyVerification, type SubmissionReview } from "@/lib/starplayer/evaluation";
import { StarplayerEvaluationStore } from "@/lib/starplayer/evaluation-sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function error(message: string, status: number): Response {
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const month = new URL(request.url).searchParams.get("month") || todayInManila().slice(0, 7);
  if (!validEvaluationMonth(month)) return error("Choose a current or past month in YYYY-MM format.", 400);
  try {
    const evaluationStore = new StarplayerEvaluationStore();
    const { submissions, members, reviews, verifications, stale } = await evaluationStore.snapshot();
    const monthlySubmissions = submissions.filter((entry) => entry.taskDate.startsWith(`${month}-`))
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
    return Response.json({ month, closed: month < todayInManila().slice(0, 7), stale,
      players: evaluateStarplayers(month, submissions, reviews, verifications, members),
      submissions: monthlySubmissions.map((entry) => ({ ...entry, review: reviews.find((review) => review.submissionId === entry.id) ?? null })),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (caught) {
    console.error("Could not load Starplayer evaluation:", caught);
    return error((caught as { status?: number; code?: number })?.status === 429 || (caught as { code?: number })?.code === 429
      ? "Google Sheets is temporarily busy. Please retry in a moment." : "SP Evaluation is unavailable. Please try again.", 503);
  }
}

export async function POST(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  if (request.headers.get("origin") !== new URL(request.url).origin) return error("Invalid request origin.", 403);
  const raw = await request.text();
  if (raw.length > 12_000) return error("Request is too large.", 413);
  let input: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return error("Invalid request.", 400);
    input = parsed;
  } catch { return error("Invalid request.", 400); }
  try {
    const store = new StarplayerEvaluationStore();
    if (input.action === "review") {
      if (typeof input.submissionId !== "string" || !input.submissionId || input.submissionId.length > 150 ||
        (input.status !== "approved" && input.status !== "rejected") ||
        typeof input.note !== "string" || input.note.length > 300) return error("Invalid submission review.", 400);
      const snapshot = await store.snapshot();
      if (!snapshot.submissions.some((entry) => entry.id === input.submissionId)) return error("Submission not found.", 404);
      const review: SubmissionReview = { submissionId: input.submissionId, status: input.status, note: input.note.trim(), reviewedAt: new Date().toISOString() };
      await store.saveReview(review);
      return Response.json({ review }, { headers: { "Cache-Control": "no-store" } });
    }
    if (input.action === "verification") {
      if (typeof input.month !== "string" || !validEvaluationMonth(input.month) ||
        typeof input.userId !== "string" || !/^\d{17,20}$/.test(input.userId) ||
        typeof input.additionalValidPosts !== "number" || !Number.isInteger(input.additionalValidPosts) || input.additionalValidPosts < 0 || input.additionalValidPosts > 100_000 ||
        !validManualTaskCredits(input.manualTasks, input.month) ||
        typeof input.events !== "number" || !Number.isInteger(input.events) || input.events < 0 || input.events > 100 ||
        typeof input.responsive !== "boolean" || typeof input.timely !== "boolean" ||
        typeof input.notes !== "string" || input.notes.length > 500) return error("Invalid monthly verification.", 400);
      const { submissions, members } = await store.snapshot();
      if (!submissions.some((entry) => entry.userId === input.userId) && !members.some((member) => member.userId === input.userId)) return error("Starplayer not found.", 404);
      const verification: MonthlyVerification = {
        month: input.month, userId: input.userId, additionalValidPosts: input.additionalValidPosts,
        manualTasks: input.manualTasks.map((item) => ({ ...item, note: item.note.trim() })),
        events: input.events, responsive: input.responsive, timely: input.timely,
        notes: input.notes.trim(), updatedAt: new Date().toISOString(),
      };
      await store.saveVerification(verification);
      return Response.json({ verification }, { headers: { "Cache-Control": "no-store" } });
    }
    return error("Unknown evaluation action.", 400);
  } catch (caught) {
    console.error("Could not save Starplayer evaluation:", caught);
    return error((caught as { status?: number; code?: number })?.status === 429 || (caught as { code?: number })?.code === 429
      ? "Google Sheets is temporarily busy. Your review was not confirmed; please retry after checking its status."
      : "Could not save SP Evaluation. Please retry.", 503);
  }
}
