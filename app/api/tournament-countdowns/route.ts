import { randomUUID } from "node:crypto";
import { requireAdmin } from "@/lib/admin/auth";
import { requireSameOrigin } from "@/lib/request";
import { arcadeRelay } from "@/lib/games/relay";
import { COUNTDOWN_CHANNEL_ID, countdownKind, validateCountdown, type TournamentCountdown } from "@/lib/tournament-countdowns/core";
import { TournamentCountdownStore } from "@/lib/tournament-countdowns/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function error(message: string, status: number): Response {
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

async function publish(item: TournamentCountdown): Promise<string> {
  if (!item.enabled && !item.messageId) return "";
  const response = await arcadeRelay({ operation: "tournament-countdown", countdown: item });
  if (!response.ok) throw new Error(`Discord countdown relay returned ${response.status}`);
  const result: { messageId?: string } = await response.json();
  if (!result.messageId || !/^\d{17,20}$/.test(result.messageId)) throw new Error("Discord countdown message ID is missing.");
  return result.messageId;
}

export async function GET(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const countdowns = await new TournamentCountdownStore().read();
    return Response.json({ countdowns, channelId: COUNTDOWN_CHANNEL_ID, timeZone: "Asia/Manila" },
      { headers: { "Cache-Control": "no-store" } });
  } catch (caught) {
    console.error("Could not read tournament countdowns:", caught);
    return error("Tournament countdowns are unavailable. Please retry.", 503);
  }
}

export async function POST(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const originDenied = requireSameOrigin(request);
  if (originDenied) return originDenied;
  const raw = await request.text();
  if (raw.length > 2500) return error("Request is too large.", 413);
  let input: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return error("Invalid countdown request.", 400);
    input = parsed;
  } catch { return error("Invalid countdown request.", 400); }
  if (!countdownKind(input.kind) || typeof input.revision !== "string" || input.revision.length > 100 ||
    (input.action !== "save" && input.action !== "publish")) return error("Invalid countdown request.", 400);
  try {
    const store = new TournamentCountdownStore();
    const current = (await store.read()).find((item) => item.kind === input.kind)!;
    if (input.revision !== current.revision) return error("The schedule changed elsewhere. Refresh before saving.", 409);
    let item = current;
    if (input.action === "save") {
      const draft = {
        title: input.title, description: input.description, startsAt: input.startsAt,
        endsAt: input.endsAt, enabled: input.enabled,
      };
      const problem = validateCountdown(draft as TournamentCountdown);
      if (problem) return error(problem, 400);
      item = { ...current, title: (draft.title as string).trim(), description: (draft.description as string).trim(),
        startsAt: draft.startsAt as string, endsAt: draft.endsAt as string, enabled: draft.enabled as boolean,
        revision: randomUUID(), updatedAt: new Date().toISOString() };
      await store.save(item);
    }
    try {
      const messageId = await publish(item);
      if (!(await store.markPublished(item.kind, item.revision, messageId))) {
        return error("The schedule changed while publishing. Refresh and publish it again.", 409);
      }
      return Response.json({ countdown: { ...item, messageId, publishedRevision: item.revision },
        channelId: COUNTDOWN_CHANNEL_ID }, { headers: { "Cache-Control": "no-store" } });
    } catch (caught) {
      console.error("Tournament countdown saved but Discord publishing failed:", caught);
      return Response.json({ countdown: item, channelId: COUNTDOWN_CHANNEL_ID,
        warning: "Schedule saved, but Discord could not confirm the message. Use Retry publish." },
      { status: 202, headers: { "Cache-Control": "no-store" } });
    }
  } catch (caught) {
    console.error("Could not save tournament countdown:", caught);
    return error("Could not save the tournament countdown. Please retry.", 503);
  }
}
