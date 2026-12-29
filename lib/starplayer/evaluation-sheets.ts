import { GoogleAuth } from "google-auth-library";
import { parseStarplayerMembers, parseStarplayerSubmissions, starplayerSheetId } from "./sheets";
import type { StarplayerRoleMember, StarplayerSubmission } from "./core";
import { validManualTaskCredits, type ManualTaskCredit, type MonthlyVerification, type SubmissionReview } from "./evaluation";

const REVIEW_TAB = "StarplayerReviews";
const METRICS_TAB = "StarplayerMonthlyVerification";
const REVIEW_HEADERS = ["Submission ID", "Decision", "Reviewer Note", "Reviewed At (UTC)"];
const METRICS_HEADERS = ["Month (Manila)", "Discord User ID", "Additional Valid Comments/Posts", "Events Participated",
  "Responded & Gave Feedback", "Timely & Promoted Topics", "Verification Notes", "Updated At (UTC)", "Approved Staff Task Credits (JSON)"];
type Values = { values?: unknown[][] };
type Metadata = { sheets?: Array<{ properties?: { title?: string } }> };
type BatchValues = { valueRanges?: Array<{ values?: unknown[][] }> };
export type EvaluationSnapshot = {
  submissions: StarplayerSubmission[]; members: StarplayerRoleMember[];
  reviews: SubmissionReview[]; verifications: MonthlyVerification[];
  stale: boolean;
};
type SnapshotData = Omit<EvaluationSnapshot, "stale">;
let cached: { sheetId: string; at: number; data: SnapshotData } | null = null;
let pending: { sheetId: string; version: number; promise: Promise<SnapshotData> } | null = null;
let cacheVersion = 0;
const FRESH_MS = 20_000;
const STALE_ON_QUOTA_MS = 120_000;

function isQuotaError(error: unknown): boolean {
  return (error as { status?: number; code?: number })?.status === 429 ||
    (error as { status?: number; code?: number })?.code === 429;
}

function parseReviews(rows: unknown[][]): SubmissionReview[] {
  const latest = new Map<string, SubmissionReview>();
  for (const row of rows) if (row[0] && (row[1] === "approved" || row[1] === "rejected")) {
    latest.set(String(row[0]), { submissionId: String(row[0]), status: row[1] as SubmissionReview["status"],
      note: String(row[2] ?? ""), reviewedAt: String(row[3] ?? "") });
  }
  return [...latest.values()];
}

function parseVerifications(rows: unknown[][]): MonthlyVerification[] {
  const latest = new Map<string, MonthlyVerification>();
  for (const row of rows) if (row[0] && row[1]) {
    let manualTasks: ManualTaskCredit[] = [];
    try {
      const parsed = JSON.parse(String(row[8] || "[]"));
      if (validManualTaskCredits(parsed, String(row[0]))) manualTasks = parsed;
    } catch { /* Older rows have no task-credit column. */ }
    const item: MonthlyVerification = {
      month: String(row[0]), userId: String(row[1]), additionalValidPosts: Number(row[2]) || 0,
      events: Number(row[3]) || 0, responsive: row[4] === true || String(row[4]).toUpperCase() === "TRUE",
      timely: row[5] === true || String(row[5]).toUpperCase() === "TRUE", notes: String(row[6] ?? ""),
      updatedAt: String(row[7] ?? ""), manualTasks,
    };
    latest.set(`${item.month}:${item.userId}`, item);
  }
  return [...latest.values()];
}

export class StarplayerEvaluationStore {
  private readonly auth: GoogleAuth;
  private readonly sheetId: string;
  private prepared = false;

  constructor(sheetId = starplayerSheetId()) {
    this.sheetId = sheetId;
    const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
    const key = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");
    if (!email || !key) throw new Error("Starplayer evaluation sheet credentials are missing.");
    this.auth = new GoogleAuth({ credentials: { client_email: email, private_key: key },
      scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
  }

  private async request<T>(path: string, method: "GET" | "POST" | "PUT", data?: unknown): Promise<T> {
    const client = await this.auth.getClient();
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await client.request<T>({ url: `https://sheets.googleapis.com/v4/spreadsheets/${this.sheetId}${path}`, method, data });
        return response.data;
      } catch (error) {
        // Google Sheets read quotas reset each minute. Retry briefly, then use a recent cached view for reads.
        if (!isQuotaError(error) || method !== "GET" || attempt >= 3) throw error;
        await new Promise((resolve) => setTimeout(resolve, 1000 * (2 ** attempt)));
      }
    }
  }

  private async values(range: string): Promise<unknown[][]> {
    return (await this.request<Values>(`/values/${encodeURIComponent(range)}`, "GET")).values ?? [];
  }

  private async put(range: string, rows: unknown[][]): Promise<void> {
    await this.request(`/values/${encodeURIComponent(range)}?valueInputOption=RAW`, "PUT", { range, majorDimension: "ROWS", values: rows });
  }

  private async append(range: string, rows: unknown[][]): Promise<void> {
    await this.request(`/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, "POST",
      { range, majorDimension: "ROWS", values: rows });
  }

  async setup(): Promise<void> {
    if (this.prepared) return;
    const tabs = [[REVIEW_TAB, REVIEW_HEADERS, "D"], [METRICS_TAB, METRICS_HEADERS, "I"]] as const;
    const metadata = await this.request<Metadata>("?fields=sheets.properties", "GET");
    const existing = new Set((metadata.sheets ?? []).map((sheet) => sheet.properties?.title));
    const missing = tabs.filter(([name]) => !existing.has(name));
    if (missing.length) {
      try {
        await this.request(":batchUpdate", "POST", { requests: missing.map(([title]) => ({ addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } } })) });
      } catch (error) {
        const updated = await this.request<Metadata>("?fields=sheets.properties", "GET");
        if (missing.some(([name]) => !(updated.sheets ?? []).some((sheet) => sheet.properties?.title === name))) throw error;
      }
    }
    for (const [name, headers, last] of tabs) {
      const saved = (await this.values(`${name}!A1:${last}1`))[0]?.map(String) ?? [];
      if (name === METRICS_TAB && saved.length === METRICS_HEADERS.length - 1 &&
        JSON.stringify(saved) === JSON.stringify(METRICS_HEADERS.slice(0, -1))) {
        await this.put(`${METRICS_TAB}!I1`, [[METRICS_HEADERS[8]]]);
      } else if (saved.length && JSON.stringify(saved) !== JSON.stringify(headers)) throw new Error(`${name} has unexpected headers.`);
      if (!saved.length) {
        if ((await this.values(`${name}!A2:A2`)).length) throw new Error(`${name} has data beneath its missing header.`);
        await this.put(`${name}!A1:${last}1`, [headers]);
      }
    }
    this.prepared = true;
  }

  async reviews(): Promise<SubmissionReview[]> {
    await this.setup();
    return parseReviews(await this.values(`${REVIEW_TAB}!A2:D`));
  }

  async verifications(): Promise<MonthlyVerification[]> {
    await this.setup();
    return parseVerifications(await this.values(`${METRICS_TAB}!A2:I`));
  }

  /** Read all four evaluation ranges with one Sheets read instead of rechecking six headers on every request. */
  async snapshot(): Promise<EvaluationSnapshot> {
    const now = Date.now();
    if (cached?.sheetId === this.sheetId && now - cached.at < FRESH_MS) return { ...cached.data, stale: false };
    if (pending?.sheetId === this.sheetId && pending.version === cacheVersion) {
      try { return { ...await pending.promise, stale: false }; }
      catch (error) {
        if (isQuotaError(error) && cached?.sheetId === this.sheetId && Date.now() - cached.at < STALE_ON_QUOTA_MS) {
          return { ...cached.data, stale: true };
        }
        throw error;
      }
    }
    const version = cacheVersion;
    const load = async (): Promise<SnapshotData> => {
      const ranges = ["StarplayerSubmissions!A2:N", "StarplayerMembers!A2:D",
        `${REVIEW_TAB}!A2:D`, `${METRICS_TAB}!A2:I`];
      const query = new URLSearchParams(ranges.map((range) => ["ranges", range]));
      const batch = () => this.request<BatchValues>(`/values:batchGet?${query}`, "GET");
      let result: BatchValues;
      try { result = await batch(); }
      catch (error) {
        if ((error as { status?: number })?.status !== 400) throw error;
        // A newly configured Sheet may not have the two evaluation tabs yet.
        await this.setup();
        result = await batch();
      }
      const rows = result.valueRanges?.map((range) => range.values ?? []) ?? [];
      if (rows.length !== ranges.length) throw new Error("Starplayer evaluation ranges are incomplete.");
      return {
        submissions: parseStarplayerSubmissions(rows[0]), members: parseStarplayerMembers(rows[1]),
        reviews: parseReviews(rows[2]), verifications: parseVerifications(rows[3]),
      };
    };
    const loadPromise = load();
    const current = { sheetId: this.sheetId, version, promise: loadPromise };
    pending = current;
    try {
      const data = await loadPromise;
      if (cacheVersion === version) cached = { sheetId: this.sheetId, at: Date.now(), data };
      return { ...data, stale: false };
    } catch (error) {
      if (isQuotaError(error) && cached?.sheetId === this.sheetId && Date.now() - cached.at < STALE_ON_QUOTA_MS) {
        return { ...cached.data, stale: true };
      }
      throw error;
    } finally {
      if (pending === current) pending = null;
    }
  }

  async saveReview(review: SubmissionReview): Promise<void> {
    // Append a new decision so changes remain auditable and reviewing a player requires no extra read.
    await this.append(`${REVIEW_TAB}!A:D`, [[review.submissionId, review.status, review.note, review.reviewedAt]]);
    cacheVersion++;
    if (cached?.sheetId === this.sheetId) cached = { ...cached, at: Date.now(), data: { ...cached.data,
      reviews: [...cached.data.reviews.filter((item) => item.submissionId !== review.submissionId), review] } };
  }

  async saveVerification(item: MonthlyVerification): Promise<void> {
    await this.setup();
    await this.append(`${METRICS_TAB}!A:I`, [[item.month, item.userId, item.additionalValidPosts, item.events,
      item.responsive, item.timely, item.notes, item.updatedAt, JSON.stringify(item.manualTasks)]]);
    cacheVersion++;
    if (cached?.sheetId === this.sheetId) cached = { ...cached, at: Date.now(), data: { ...cached.data,
      verifications: [...cached.data.verifications.filter((value) => value.month !== item.month || value.userId !== item.userId), item] } };
  }
}
