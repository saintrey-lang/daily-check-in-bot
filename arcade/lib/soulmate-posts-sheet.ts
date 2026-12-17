import { GoogleAuth } from "google-auth-library";

const TAB = "SoulmateChampionPosts";
const HEADERS = ["Discord ID", "Champion", "Discord Message URL", "Posted At (UTC)"];
type Values = { values?: unknown[][] };
type Metadata = { sheets?: Array<{ properties?: { title?: string } }> };

class SoulmatePostsStore {
  private readonly sheetId: string;
  private readonly auth: GoogleAuth;
  private prepared = false;

  constructor() {
    const sheet = process.env.CHECKIN_GOOGLE_SHEET_ID?.trim() || "";
    this.sheetId = sheet.match(/\/spreadsheets\/d\/([\w-]+)/)?.[1] || sheet;
    const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
    const privateKey = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");
    if (!/^[\w-]{20,}$/.test(this.sheetId) || !email || !privateKey) throw new Error("Soulmate post sheet is not configured");
    this.auth = new GoogleAuth({ credentials: { client_email: email, private_key: privateKey }, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
  }

  private async request<T>(path: string, method: "GET" | "POST" | "PUT", data?: unknown): Promise<T> {
    const client = await this.auth.getClient();
    const response = await client.request<T>({ url: `https://sheets.googleapis.com/v4/spreadsheets/${this.sheetId}${path}`, method, data });
    return response.data;
  }

  private async values(range: string): Promise<unknown[][]> {
    return (await this.request<Values>(`/values/${encodeURIComponent(range)}`, "GET")).values ?? [];
  }

  private async prepare() {
    if (this.prepared) return;
    const metadata = await this.request<Metadata>("?fields=sheets.properties", "GET");
    if (!(metadata.sheets ?? []).some((sheet) => sheet.properties?.title === TAB)) {
      try {
        await this.request(":batchUpdate", "POST", { requests: [{ addSheet: { properties: { title: TAB, gridProperties: { frozenRowCount: 1 } } } }] });
      } catch (error) {
        const updated = await this.request<Metadata>("?fields=sheets.properties", "GET");
        if (!(updated.sheets ?? []).some((sheet) => sheet.properties?.title === TAB)) throw error;
      }
    }
    const header = (await this.values(`${TAB}!A1:D1`))[0]?.map(String) ?? [];
    if (header.length && JSON.stringify(header) !== JSON.stringify(HEADERS)) throw new Error("Soulmate post sheet has unexpected headers");
    if (!header.length) await this.request(`/values/${encodeURIComponent(`${TAB}!A1:D1`)}?valueInputOption=RAW`, "PUT", { range: `${TAB}!A1:D1`, majorDimension: "ROWS", values: [HEADERS] });
    this.prepared = true;
  }

  async get(discordId: string): Promise<string | null> {
    await this.prepare();
    const rows = await this.values(`${TAB}!A2:D`);
    const row = rows.find((entry) => String(entry[0] || "") === discordId && typeof entry[2] === "string");
    return row ? String(row[2]) : null;
  }

  async save(discordId: string, champion: string, messageUrl: string): Promise<void> {
    await this.prepare();
    const rows = await this.values(`${TAB}!A2:D`);
    const index = rows.findIndex((entry) => String(entry[0] || "") === discordId);
    const row = [discordId, champion, messageUrl, new Date().toISOString()];
    if (index >= 0) await this.request(`/values/${encodeURIComponent(`${TAB}!A${index + 2}:D${index + 2}`)}?valueInputOption=RAW`, "PUT", { range: `${TAB}!A${index + 2}:D${index + 2}`, majorDimension: "ROWS", values: [row] });
    else await this.request(`/values/${encodeURIComponent(`${TAB}!A:D`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, "POST", { range: `${TAB}!A:D`, majorDimension: "ROWS", values: [row] });
  }
}

let sharedStore: SoulmatePostsStore | undefined;
export function soulmatePostsStore() {
  return sharedStore ??= new SoulmatePostsStore();
}
