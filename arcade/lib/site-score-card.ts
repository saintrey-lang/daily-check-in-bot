import sharp from "sharp";

const ARCADE_ORIGIN = "https://golden-spatula-arcade.vercel.app";

function xml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[char]!);
}

export async function scoreCard(input: { name: string; game: "crosswords" | "puzzle"; score: number; elapsed: number; moves?: number; completed: boolean }): Promise<Buffer> {
  const response = await fetch(`${ARCADE_ORIGIN}/prismatic-tour-cover.webp`, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("Prismatic Tour artwork is unavailable");
  const cover = Buffer.from(await response.arrayBuffer());
  const title = input.game === "puzzle" ? "PICTURE PUZZLE" : "CROSSWORD";
  const detail = `${Math.floor(input.elapsed / 60)}m ${input.elapsed % 60}s${input.moves === undefined ? "" : `  •  ${input.moves} MOVES`}`;
  const snow = Array.from({ length: 43 }, (_, index) => {
    const x = (index * 173 + 53) % 1200;
    const y = (index * 191 + 37) % 670;
    const r = index % 6 === 0 ? 3.2 : 1.3;
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="${index % 4 === 0 ? .74 : .32}"/>`;
  }).join("");
  const foreground = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675">
    <defs>
      <linearGradient id="shade"><stop stop-color="#090d23" stop-opacity=".94"/><stop offset=".65" stop-color="#1b102c" stop-opacity=".77"/><stop offset="1" stop-color="#171124" stop-opacity=".12"/></linearGradient>
      <linearGradient id="prism" x2="1" y2="1"><stop stop-color="#f9dd94"/><stop offset=".23" stop-color="#b5f7f0"/><stop offset=".49" stop-color="#d7b8ff"/><stop offset=".7" stop-color="#ffb1ad"/><stop offset="1" stop-color="#ffedaa"/></linearGradient>
      <linearGradient id="ribbon"><stop stop-color="#7b1328"/><stop offset=".5" stop-color="#bd3442"/><stop offset="1" stop-color="#7a1836"/></linearGradient>
    </defs>
    <rect width="1200" height="675" fill="url(#shade)"/>
    <path d="M0 0H1200V14H0Z" fill="url(#prism)"/><path d="M0 661H1200V675H0Z" fill="url(#ribbon)"/>
    <path d="M872 0L718 675M1070 0L860 675M1200 250L998 675" stroke="#e1b8ff" stroke-width="2" opacity=".32"/>
    <path d="M1058 40l42 59-42 59-42-59zM979 127l26 36-26 36-26-36z" fill="none" stroke="url(#prism)" stroke-width="3" opacity=".8"/>
    <path d="M1080 0v83m0 0l-23 34 23 34 23-34z" fill="#ae1e42" stroke="#f5d291" stroke-width="3"/>
    ${snow}
    <rect x="42" y="39" width="710" height="592" rx="30" fill="#0b1025" fill-opacity=".71" stroke="url(#prism)" stroke-width="3"/>
    <path d="M76 75h78l-39 32z" fill="#d9f7f2"/><path d="M84 100v52" stroke="#cbf5e8" stroke-width="2"/>
    <text x="178" y="97" fill="#e9fff9" font-family="Arial,sans-serif" font-size="26" font-weight="900" letter-spacing="5">GOLDEN SPATULA</text>
    <text x="84" y="153" fill="#f5d496" font-family="Arial,sans-serif" font-size="21" font-weight="800" letter-spacing="6">PRISMATIC TOUR  /  HOLIDAY ARCADE</text>
    <path d="M84 179H710" stroke="#e4d6ef" opacity=".52"/>
    <text x="84" y="244" fill="#e7fff6" font-family="Arial,sans-serif" font-size="26" font-weight="800" letter-spacing="4">${input.completed ? "CHRISTMAS CHAMPION ✦" : "HOLIDAY GAME PROGRESS ✦"}</text>
    <text x="84" y="314" fill="#ffffff" font-family="Arial,sans-serif" font-size="52" font-weight="900">${title}</text>
    <text x="84" y="390" fill="#b9f5ed" font-family="Arial,sans-serif" font-size="26" font-weight="700">${xml(input.name.slice(0, 35))}</text>
    <text x="84" y="505" fill="url(#prism)" font-family="Arial,sans-serif" font-size="99" font-weight="900">${input.score.toLocaleString("en-US")}</text>
    <text x="84" y="548" fill="#faf0da" font-family="Arial,sans-serif" font-size="21" font-weight="800" letter-spacing="3">POINTS  /  ${xml(detail)}</text>
    <text x="84" y="599" fill="#f1b8c1" font-family="Arial,sans-serif" font-size="20" font-weight="800" letter-spacing="2">✦  MERRY CHRISTMAS, TACTICIAN!  ✦</text>
    <path d="M905 598l20-47 20 47 51 6-38 31 11 40-44-26-44 26 11-40-38-31z" fill="url(#prism)" opacity=".9"/>
  </svg>`);
  return sharp(cover).resize(1200, 675, { fit: "cover" }).composite([{ input: foreground }]).png({ compressionLevel: 8 }).toBuffer();
}
