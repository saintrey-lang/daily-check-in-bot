import { GoogleAuth } from "google-auth-library";
import { starplayerSheetId } from "./sheets";
import type { MonthlyVerification, SubmissionReview } from "./evaluation";

const REVIEW_TAB = "StarplayerReviews";
const METRICS_TAB = "StarplayerMonthlyVerification";
const REVIEW_HEADERS = ["Submission ID", "Decision", "Reviewer Note", "Reviewed At (UTC)"];
const METRICS_HEADERS = ["Month (Manila)", "Discord User ID", "Additional Valid Comments/Posts", "Events Participated",
  "Responded & Gave Feedback", "Timely & Promoted Topics", "Verification Notes", "Updated At (UTC)"];
type Values = { values?: unknown[][] };
type Metadata = { sheets?: Array<{ properties?: { title?: string } }> };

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
    const response = await client.request<T>({ url: `https://sheets.googleapis.com/v4/spreadsheets/${this.sheetId}${path}`, method, data });
    return response.data;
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
    const tabs = [[REVIEW_TAB, REVIEW_HEADERS, "D"], [METRICS_TAB, METRICS_HEADERS, "H"]] as const;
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
      if (saved.length && JSON.stringify(saved) !== JSON.stringify(headers)) throw new Error(`${name} has unexpected headers.`);
      if (!saved.length) {
        if ((await this.values(`${name}!A2:A2`)).length) throw new Error(`${name} has data beneath its missing header.`);
        await this.put(`${name}!A1:${last}1`, [headers]);
      }
    }
    this.prepared = true;
  }

  async reviews(): Promise<SubmissionReview[]> {
    await this.setup();
    return (await this.values(`${REVIEW_TAB}!A2:D`)).flatMap((row) => row[0] && (row[1] === "approved" || row[1] === "rejected") ? [{
      submissionId: String(row[0]), status: row[1] as SubmissionReview["status"],
      note: String(row[2] ?? ""), reviewedAt: String(row[3] ?? ""),
    }] : []);
  }

  async verifications(): Promise<MonthlyVerification[]> {
    await this.setup();
    return (await this.values(`${METRICS_TAB}!A2:H`)).flatMap((row) => row[0] && row[1] ? [{
      month: String(row[0]), userId: String(row[1]), additionalValidPosts: Number(row[2]) || 0,
      events: Number(row[3]) || 0, responsive: row[4] === true || String(row[4]).toUpperCase() === "TRUE",
      timely: row[5] === true || String(row[5]).toUpperCase() === "TRUE", notes: String(row[6] ?? ""),
      updatedAt: String(row[7] ?? ""),
    }] : []);
  }

  async saveReview(review: SubmissionReview): Promise<void> {
    await this.setup();
    const rows = await this.values(`${REVIEW_TAB}!A2:D`);
    const index = rows.findIndex((row) => String(row[0] ?? "") === review.submissionId);
    const data = [[review.submissionId, review.status, review.note, review.reviewedAt]];
    if (index >= 0) await this.put(`${REVIEW_TAB}!A${index + 2}:D${index + 2}`, data);
    else await this.append(`${REVIEW_TAB}!A:D`, data);
  }

  async saveVerification(item: MonthlyVerification): Promise<void> {
    await this.setup();
    const rows = await this.values(`${METRICS_TAB}!A2:H`);
    const index = rows.findIndex((row) => String(row[0] ?? "") === item.month && String(row[1] ?? "") === item.userId);
    const data = [[item.month, item.userId, item.additionalValidPosts, item.events, item.responsive, item.timely, item.notes, item.updatedAt]];
    if (index >= 0) await this.put(`${METRICS_TAB}!A${index + 2}:H${index + 2}`, data);
    else await this.append(`${METRICS_TAB}!A:H`, data);
  }
}
