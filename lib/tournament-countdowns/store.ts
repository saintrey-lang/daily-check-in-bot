import { GoogleAuth } from "google-auth-library";
import { starplayerSheetId } from "../starplayer/sheets";
import { COUNTDOWN_KINDS, emptyCountdown, type CountdownKind, type TournamentCountdown } from "./core";

const TAB = "TournamentCountdowns";
const HEADERS = ["Type", "Title", "Description", "Starts At (UTC)", "Ends At (UTC)", "Discord Message ID",
  "Published Revision", "Revision", "Enabled", "Updated At (UTC)"];
type Values = { values?: unknown[][] };
type Metadata = { sheets?: Array<{ properties?: { title?: string } }> };

function rowNumber(kind: CountdownKind): number {
  return COUNTDOWN_KINDS.indexOf(kind) + 2;
}

function parseRow(kind: CountdownKind, row: unknown[] = []): TournamentCountdown {
  if (row[0] !== kind) return emptyCountdown(kind);
  return {
    kind, title: String(row[1] ?? ""), description: String(row[2] ?? ""),
    startsAt: String(row[3] ?? ""), endsAt: String(row[4] ?? ""),
    messageId: String(row[5] ?? ""), publishedRevision: String(row[6] ?? ""),
    revision: String(row[7] ?? ""),
    enabled: row[8] === true || String(row[8]).toUpperCase() === "TRUE",
    updatedAt: String(row[9] ?? ""),
  };
}

export class TournamentCountdownStore {
  private readonly sheetId = starplayerSheetId();
  private readonly auth: GoogleAuth;

  constructor() {
    const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
    const key = process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, "\n");
    if (!email || !key) throw new Error("Tournament countdown Sheet credentials are missing.");
    this.auth = new GoogleAuth({ credentials: { client_email: email, private_key: key },
      scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
  }

  private async request<T>(path: string, method: "GET" | "PUT" | "POST", data?: unknown): Promise<T> {
    const client = await this.auth.getClient();
    for (let attempt = 0; ; attempt++) {
      try {
        return (await client.request<T>({
          url: `https://sheets.googleapis.com/v4/spreadsheets/${this.sheetId}${path}`, method, data,
        })).data;
      } catch (error) {
        const failure = error as { status?: number; code?: number };
        if (method !== "GET" || (failure.status !== 429 && failure.code !== 429) || attempt >= 2) throw error;
        await new Promise((resolve) => setTimeout(resolve, 1000 * (2 ** attempt)));
      }
    }
  }

  private async values(range: string): Promise<unknown[][]> {
    return (await this.request<Values>(`/values/${encodeURIComponent(range)}`, "GET")).values ?? [];
  }

  private async put(range: string, rows: unknown[][]): Promise<void> {
    await this.request(`/values/${encodeURIComponent(range)}?valueInputOption=RAW`, "PUT",
      { range, majorDimension: "ROWS", values: rows });
  }

  private async setup(): Promise<void> {
    const metadata = await this.request<Metadata>("?fields=sheets.properties", "GET");
    if (!(metadata.sheets ?? []).some((sheet) => sheet.properties?.title === TAB)) {
      try {
        await this.request(":batchUpdate", "POST", { requests: [{ addSheet: { properties: {
          title: TAB, gridProperties: { frozenRowCount: 1 },
        } } }] });
      } catch (error) {
        const updated = await this.request<Metadata>("?fields=sheets.properties", "GET");
        if (!(updated.sheets ?? []).some((sheet) => sheet.properties?.title === TAB)) throw error;
      }
    }
    const header = (await this.values(`${TAB}!A1:J1`))[0]?.map(String) ?? [];
    if (header.length && JSON.stringify(header) !== JSON.stringify(HEADERS)) throw new Error("Tournament countdown Sheet headers differ.");
    if (!header.length) {
      if ((await this.values(`${TAB}!A2:A2`)).length) throw new Error("Tournament countdown data has no header.");
      await this.put(`${TAB}!A1:J1`, [HEADERS]);
    }
  }

  async read(): Promise<TournamentCountdown[]> {
    let rows: unknown[][];
    try { rows = await this.values(`${TAB}!A1:J4`); }
    catch (error) {
      if ((error as { status?: number })?.status !== 400) throw error;
      await this.setup();
      rows = await this.values(`${TAB}!A1:J4`);
    }
    if (!rows[0]?.length) {
      await this.setup();
      rows = await this.values(`${TAB}!A1:J4`);
    }
    if (JSON.stringify(rows[0]?.map(String)) !== JSON.stringify(HEADERS)) throw new Error("Tournament countdown Sheet headers differ.");
    return COUNTDOWN_KINDS.map((kind, index) => parseRow(kind, rows[index + 1]));
  }

  async save(item: TournamentCountdown): Promise<void> {
    const row = rowNumber(item.kind);
    await this.put(`${TAB}!A${row}:J${row}`, [[item.kind, item.title, item.description, item.startsAt,
      item.endsAt, item.messageId, item.publishedRevision, item.revision, item.enabled, item.updatedAt]]);
  }

  async markPublished(kind: CountdownKind, revision: string, messageId: string): Promise<boolean> {
    const current = (await this.read()).find((item) => item.kind === kind);
    if (current?.revision !== revision) return false;
    const row = rowNumber(kind);
    await this.put(`${TAB}!F${row}:G${row}`, [[messageId, revision]]);
    return true;
  }
}
