import { readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";

type Kind = "daily" | "weekly" | "monthly";
type BannerInput = { kind: Kind; title: string; startsAt: string; endsAt: string; enabled: boolean };
const ARCADE_ORIGIN = "https://golden-spatula-arcade.vercel.app";
const COLORS: Record<Kind, string> = { daily: "#b5f7f0", weekly: "#f6b9dc", monthly: "#ffe3a7" };
let fontReady: Promise<string> | undefined;

async function fontFile(): Promise<string> {
  if (!fontReady) fontReady = (async () => {
    let encoded: string;
    try { encoded = await readFile(join(process.cwd(), "public", "countdown-font.b64"), "utf8"); }
    catch {
      // Next's static assets may be served outside the serverless function bundle.
      const response = await fetch(`${ARCADE_ORIGIN}/countdown-font.b64`, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error("Countdown font is unavailable.");
      encoded = await response.text();
    }
    const bytes = Buffer.from(encoded.trim(), "base64");
    if (bytes.length < 10_000 || bytes.length > 1_000_000) throw new Error("Countdown font size is invalid.");
    const cached = join(tmpdir(), "gs-countdown-font.ttf");
    await writeFile(cached, bytes);
    return cached;
  })().catch((error) => { fontReady = undefined; throw error; });
  return fontReady;
}

function label(value: string, color: string, size: number, width: number, left: number, top: number, fontfile: string) {
  return { input: { text: { text: `<span foreground="${color}">${xml(value)}</span>`,
    font: `GS Countdown Bold ${size}`, fontfile, width, rgba: true } }, left, top };
}

function xml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[char]!);
}

function lines(value: string): string[] {
  const words = value.trim().split(/\s+/);
  const result: string[] = [];
  for (const word of words) {
    const last = result.length - 1;
    if (last >= 0 && (result[last] + " " + word).length <= 31) result[last] += " " + word;
    else result.push(word.slice(0, 31));
  }
  return result.slice(0, 2);
}

function manila(value: string): string {
  if (!value) return "TO BE ANNOUNCED";
  return new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric",
    hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(value)).toUpperCase() + " PHT";
}

export async function tournamentCountdownBanner(input: BannerInput): Promise<Buffer> {
  const [response, fontfile] = await Promise.all([
    fetch(`${ARCADE_ORIGIN}/prismatic-tour-cover.webp`, { signal: AbortSignal.timeout(10000) }), fontFile(),
  ]);
  if (!response.ok) throw new Error("Prismatic Tour cover is unavailable.");
  const cover = Buffer.from(await response.arrayBuffer());
  if (!cover.length || cover.length > 8_000_000) throw new Error("Prismatic Tour cover size is invalid.");
  const accent = COLORS[input.kind];
  const title = lines(input.title || "TOURNAMENT");
  const titleText = title.map((line, index) =>
    `<text x="83" y="${307 + index * 55}" fill="#fff" font-family="Arial,sans-serif" font-size="42" font-weight="800">${xml(line)}</text>`).join("");
  const overlay = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675">
    <defs>
      <linearGradient id="dark"><stop stop-color="#0b0b21" stop-opacity=".97"/><stop offset=".62" stop-color="#210d2a" stop-opacity=".84"/><stop offset="1" stop-color="#190a27" stop-opacity=".12"/></linearGradient>
      <linearGradient id="prism"><stop stop-color="#fff1b9"/><stop offset=".26" stop-color="#b5f7f0"/><stop offset=".54" stop-color="#e0b5fb"/><stop offset=".77" stop-color="#f7a9cf"/><stop offset="1" stop-color="#ffe9a7"/></linearGradient>
      <filter id="glow"><feGaussianBlur stdDeviation="8"/></filter>
    </defs>
    <rect width="1200" height="675" fill="url(#dark)"/>
    <path d="M0 0h1200v11H0zM0 664h1200v11H0z" fill="url(#prism)"/>
    <path d="M835 0l-180 675M1005 0L815 675M1150 0L972 675" stroke="#d9b7ed" stroke-width="2" opacity=".48"/>
    <path d="M978 91l65 98-65 98-65-98z" fill="${accent}" opacity=".26" filter="url(#glow)"/>
    <path d="M978 91l65 98-65 98-65-98zM1057 312l33 46-33 46-33-46z" fill="none" stroke="url(#prism)" stroke-width="3"/>
    <rect x="48" y="44" width="710" height="586" rx="28" fill="#080d24" fill-opacity=".76" stroke="url(#prism)" stroke-width="3"/>
    <path d="M82 83h58l-29 44z" fill="${accent}"/>
    <text x="160" y="101" fill="#fff8dd" font-family="Arial,sans-serif" font-size="24" font-weight="900" letter-spacing="4">GOLDEN SPATULA</text>
    <text x="82" y="157" fill="${accent}" font-family="Arial,sans-serif" font-size="19" font-weight="800" letter-spacing="5">PRISMATIC TOUR  /  TOURNAMENT</text>
    <path d="M82 182h638" stroke="url(#prism)" opacity=".8"/>
    <text x="82" y="245" fill="${accent}" font-family="Arial,sans-serif" font-size="32" font-weight="900" letter-spacing="4">${input.kind.toUpperCase()} TOURNAMENT</text>
    ${titleText}
    <path d="M82 438h638" stroke="#eed8ed" opacity=".5"/>
    <text x="82" y="482" fill="#c2b8d6" font-family="Arial,sans-serif" font-size="16" font-weight="800" letter-spacing="3">STARTS</text>
    <text x="82" y="515" fill="#ffffff" font-family="Arial,sans-serif" font-size="23" font-weight="800">${xml(manila(input.startsAt))}</text>
    <text x="82" y="556" fill="#c2b8d6" font-family="Arial,sans-serif" font-size="16" font-weight="800" letter-spacing="3">ENDS</text>
    <text x="82" y="588" fill="#ffffff" font-family="Arial,sans-serif" font-size="23" font-weight="800">${xml(manila(input.endsAt))}</text>
    <text x="810" y="607" fill="#fff" font-family="Arial,sans-serif" font-size="20" font-weight="900" letter-spacing="3">${input.enabled ? "THE COUNTDOWN IS ON" : "SCHEDULE PAUSED"}</text>
  </svg>`);
  // Vercel does not provide fonts to the SVG renderer. Render text with the bundled
  // Latin/Thai font through Pango so the banner never becomes empty square glyphs.
  const artwork = Buffer.from(overlay.toString().replace(/<text\b[^>]*>[\s\S]*?<\/text>/g, ""));
  const layers = [
    label("GOLDEN SPATULA", "#fff8dd", 24, 550, 160, 73, fontfile),
    label("PRISMATIC TOUR  /  TOURNAMENT", accent, 19, 640, 82, 129, fontfile),
    label(`${input.kind.toUpperCase()} TOURNAMENT`, accent, 32, 645, 82, 208, fontfile),
    label(title.join("\n"), "#ffffff", 42, 640, 82, 268, fontfile),
    label("STARTS", "#c2b8d6", 16, 200, 82, 454, fontfile),
    label(manila(input.startsAt), "#ffffff", 23, 636, 82, 486, fontfile),
    label("ENDS", "#c2b8d6", 16, 200, 82, 528, fontfile),
    label(manila(input.endsAt), "#ffffff", 23, 636, 82, 561, fontfile),
    label(input.enabled ? "THE COUNTDOWN IS ON" : "SCHEDULE PAUSED", "#ffffff", 20, 340, 810, 574, fontfile),
  ];
  return sharp(cover).resize(1200, 675, { fit: "cover" }).composite([{ input: artwork }, ...layers]).png({ compressionLevel: 8 }).toBuffer();
}

