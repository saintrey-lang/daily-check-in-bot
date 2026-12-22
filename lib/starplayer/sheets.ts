import { GoogleAuth } from "google-auth-library";
import { STARPLAYER_SHEET_ID, categoryFor, type StarplayerForumPost, type StarplayerRoleMember, type StarplayerSubmission } from "./core";

export const SUBMISSION_HEADERS = [
  "Submission ID", "Submitted At (UTC)", "Discord User ID", "Username", "Display Name",
  "Task Category", "Submission Link", "Attachment Name", "Discord Submission URL",
  "Discord Message ID", "Channel ID", "Server ID", "Task Date", "Task Title",
];
const CONFIG_HEADERS = ["Key", "Value"];
export const FORUM_HEADERS = [
  "Forum Thread ID", "Title", "Author ID", "Author Name", "Created At (UTC)",
  "Post Content", "Attachments JSON", "Tags JSON", "Discord Post URL", "Reply Count",
];
export const MEMBER_HEADERS = ["Discord User ID", "Username", "Display Name", "Avatar URL"];

type Values = { values?: unknown[][] };
type Metadata = { sheets?: Array<{ properties?: { title?: string; sheetId?: number } }> };
const preparedSheets = new Map<string, Promise<void>>();

export function parseStarplayerSubmissions(rows: unknown[][]): StarplayerSubmission[] {
  return rows.flatMap((row) => {
    const category = categoryFor(String(row[5] ?? ""));
    if (!row[0] || !category) return [];
    return [{
      id: String(row[0]), submittedAt: String(row[1] ?? ""), taskDate: String(row[12] ?? ""), taskTitle: String(row[13] ?? ""), userId: String(row[2] ?? ""),
      username: String(row[3] ?? ""), displayName: String(row[4] ?? ""), category: category.id,
      link: String(row[6] ?? ""), attachmentName: String(row[7] ?? ""),
      messageUrl: String(row[8] ?? ""), messageId: String(row[9] ?? ""),
      channelId: String(row[10] ?? ""), guildId: String(row[11] ?? ""),
    } satisfies StarplayerSubmission];
  });
}

export function parseStarplayerMembers(rows: unknown[][]): StarplayerRoleMember[] {
  return rows.flatMap((row) => row[0] ? [{
    userId: String(row[0]), username: String(row[1] ?? ""),
    displayName: String(row[2] ?? ""), avatarUrl: String(row[3] ?? ""),
  }] : []);
}

export function starplayerSheetId(): string {
  const input = process.env.STARPLAYER_GOOGLE_SHEET_ID?.trim() || STARPLAYER_SHEET_ID;
  const id = input.match(/\/spreadsheets\/d\/([\w-]+)/)?.[1] || input;
  if (!/^[\w-]{20,}$/.test(id)) throw new Error("Invalid Starplayer Google Sheet ID.");
  return id;
}

export class StarplayerSheetsStore {
  private readonly auth: GoogleAuth;
  private readonly sheetId: string;

  constructor(sheetId = starplayerSheetId()) {
    this.sheetId = sheetId;
    const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
    const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");
    if (!clientEmail || !privateKey) throw new Error("Set GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_PRIVATE_KEY.");
    this.auth = new GoogleAuth({
      credentials: { client_email: clientEmail, private_key: privateKey },
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });
  }

  private async request<T>(path: string, method: "GET" | "POST" | "PUT", data?: unknown): Promise<T> {
    const client = await this.auth.getClient();
    const response = await client.request<T>({
      url: `https://sheets.googleapis.com/v4/spreadsheets/${this.sheetId}${path}`, method, data,
    });
    return response.data;
  }

  private async values(range: string): Promise<unknown[][]> {
    return (await this.request<Values>(`/values/${encodeURIComponent(range)}`, "GET")).values ?? [];
  }

  private async put(range: string, rows: unknown[][]): Promise<void> {
    await this.request(`/values/${encodeURIComponent(range)}?valueInputOption=RAW`, "PUT", { range, majorDimension: "ROWS", values: rows });
  }

  private async append(range: string, rows: unknown[][]): Promise<void> {
    await this.request(`/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, "POST", {
      range, majorDimension: "ROWS", values: rows,
    });
  }

  async setup(): Promise<void> {
    let prepared = preparedSheets.get(this.sheetId);
    if (!prepared) {
      prepared = this.prepare();
      preparedSheets.set(this.sheetId, prepared);
    }
    try { await prepared; }
    catch (error) {
      if (preparedSheets.get(this.sheetId) === prepared) preparedSheets.delete(this.sheetId);
      throw error;
    }
  }

  private async prepare(): Promise<void> {
    const tabs = [["StarplayerSubmissions", SUBMISSION_HEADERS, "N"], ["StarplayerConfig", CONFIG_HEADERS, "B"],
      ["StarplayerForumPosts", FORUM_HEADERS, "J"], ["StarplayerMembers", MEMBER_HEADERS, "D"]] as const;
    const metadata = await this.request<Metadata>("?fields=sheets.properties", "GET");
    const existing = new Set((metadata.sheets ?? []).map((sheet) => sheet.properties?.title));
    const missing = tabs.filter(([name]) => !existing.has(name));
    if (missing.length) await this.request(":batchUpdate", "POST", { requests: missing.map(([title]) => ({ addSheet: { properties: { title } } })) });
    for (const [name, columns, last] of tabs) {
      const saved = (await this.values(`${name}!A1:${last}1`))[0]?.map(String) ?? [];
      if (name === "StarplayerSubmissions" && (saved.length === 12 || saved.length === 13) &&
        JSON.stringify(saved) === JSON.stringify(SUBMISSION_HEADERS.slice(0, saved.length))) {
        const start = saved.length === 12 ? "M" : "N";
        await this.put(`StarplayerSubmissions!${start}1:N1`, [SUBMISSION_HEADERS.slice(saved.length)]);
        continue;
      }
      if (saved.length && JSON.stringify(saved) !== JSON.stringify(columns)) {
        throw new Error(`${name} has unexpected headers. Restore its headers before using Starplayer submissions.`);
      }
      if (!saved.length) {
        if ((await this.values(`${name}!A2:A2`)).length) throw new Error(`${name} has data below a missing header.`);
        await this.put(`${name}!A1:${last}1`, [columns]);
      }
    }
  }

  async readSubmissions(): Promise<StarplayerSubmission[]> {
    return parseStarplayerSubmissions(await this.values("StarplayerSubmissions!A2:N"));
  }

  async appendSubmission(submission: StarplayerSubmission): Promise<boolean> {
    const ids = await this.values("StarplayerSubmissions!A2:A");
    if (ids.some((row) => String(row[0] ?? "") === submission.id)) return false;
    await this.append("StarplayerSubmissions!A:N", [[
      submission.id, submission.submittedAt, submission.userId, submission.username,
      submission.displayName, categoryFor(submission.category)!.label, submission.link,
      submission.attachmentName, submission.messageUrl, submission.messageId,
      submission.channelId, submission.guildId, submission.taskDate, submission.taskTitle,
    ]]);
    return true;
  }

  async readMenuMessageId(): Promise<string | null> {
    const row = (await this.values("StarplayerConfig!A2:B2"))[0];
    return row?.[0] === "menuMessageId" && row[1] ? String(row[1]) : null;
  }

  async saveMenuMessageId(id: string): Promise<void> {
    await this.put("StarplayerConfig!A2:B2", [["menuMessageId", id]]);
  }

  async readForumPosts(): Promise<StarplayerForumPost[]> {
    const rows = await this.values("StarplayerForumPosts!A2:J");
    return rows.flatMap((row) => {
      if (!row[0]) return [];
      try {
        const attachments = JSON.parse(String(row[6] || "[]"));
        const tags = JSON.parse(String(row[7] || "[]"));
        if (!Array.isArray(attachments) || !Array.isArray(tags)) return [];
        return [{
          id: String(row[0]), title: String(row[1] ?? ""), authorId: String(row[2] ?? ""),
          authorName: String(row[3] ?? ""), createdAt: String(row[4] ?? ""), content: String(row[5] ?? ""),
          attachments, tags, url: String(row[8] ?? ""), replyCount: Number(row[9] || 0),
        } satisfies StarplayerForumPost];
      } catch { return []; }
    }).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
  }

  async readForumSyncTime(): Promise<string | null> {
    const row = (await this.values("StarplayerConfig!A3:B3"))[0];
    return row?.[0] === "forumSyncedAt" && row[1] ? String(row[1]) : null;
  }

  async readRoleMembers(): Promise<StarplayerRoleMember[]> {
    return parseStarplayerMembers(await this.values("StarplayerMembers!A2:D"));
  }

  async readRoleSyncTime(): Promise<string | null> {
    const row = (await this.values("StarplayerConfig!A4:B4"))[0];
    return row?.[0] === "roleSyncedAt" && row[1] ? String(row[1]) : null;
  }

  /** Only publish a complete role roster; clear members who no longer have the SP role. */
  async replaceRoleMembers(members: StarplayerRoleMember[]): Promise<void> {
    const rows = [...members].sort((a, b) => a.userId.localeCompare(b.userId))
      .map((member) => [member.userId, member.username, member.displayName, member.avatarUrl]);
    const previous = await this.values("StarplayerMembers!A2:D");
    if (JSON.stringify(previous.map((row) => row.map(String))) !== JSON.stringify(rows)) {
      const total = Math.max(previous.length, rows.length);
      for (let offset = 0; offset < total; offset += 250) {
        const batch = Array.from({ length: Math.min(250, total - offset) }, (_, index) => rows[offset + index] ?? Array(4).fill(""));
        await this.put(`StarplayerMembers!A${offset + 2}:D${offset + batch.length + 1}`, batch);
      }
    }
    await this.put("StarplayerConfig!A4:B4", [["roleSyncedAt", new Date().toISOString()]]);
  }

  /** Replace the snapshot only after the worker has enumerated every forum thread. */
  async replaceForumPosts(posts: StarplayerForumPost[]): Promise<void> {
    const rows = [...posts].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
      .map((post) => [post.id, post.title, post.authorId, post.authorName, post.createdAt, post.content,
        JSON.stringify(post.attachments), JSON.stringify(post.tags), post.url, post.replyCount]);
    const previous = await this.values("StarplayerForumPosts!A2:J");
    if (JSON.stringify(previous.map((row) => row.map(String))) !== JSON.stringify(rows.map((row) => row.map(String)))) {
      // Writing empty rows clears removed threads without affecting any other Sheet tabs.
      const total = Math.max(previous.length, rows.length);
      for (let offset = 0; offset < total; offset += 250) {
        const batch = Array.from({ length: Math.min(250, total - offset) }, (_, index) => rows[offset + index] ?? Array(10).fill(""));
        await this.put(`StarplayerForumPosts!A${offset + 2}:J${offset + batch.length + 1}`, batch);
      }
    }
    await this.put("StarplayerConfig!A3:B3", [["forumSyncedAt", new Date().toISOString()]]);
  }
}

