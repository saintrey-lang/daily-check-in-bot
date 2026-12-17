import { ImageResponse } from "next/og";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const displayFont = readFileSync(join(process.cwd(), "lib/soulmate/fonts/bebas-neue.ttf"));
const boldFont = readFileSync(join(process.cwd(), "lib/soulmate/fonts/montserrat-bold.ttf"));

const effects = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900">
  <defs>
    <linearGradient id="prism" x1="0" y1="0" x2="1" y2="0">
      <stop stop-color="#ff4b8e"/><stop offset=".27" stop-color="#ffb65d"/>
      <stop offset=".51" stop-color="#fffae4"/><stop offset=".72" stop-color="#56efff"/>
      <stop offset="1" stop-color="#a475ff"/>
    </linearGradient>
    <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
      <stop stop-color="#ff4dab" stop-opacity=".63"/>
      <stop offset=".45" stop-color="#ffd88a" stop-opacity=".05"/>
      <stop offset="1" stop-color="#57eaff" stop-opacity=".42"/>
    </linearGradient>
    <radialGradient id="light"><stop stop-color="#fff9ed" stop-opacity=".85"/>
      <stop offset=".2" stop-color="#ff84cf" stop-opacity=".35"/><stop offset="1" stop-color="#e646ba" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <path d="M0 0H940L700 900H0Z" fill="#20072c" fill-opacity=".60"/>
  <path d="M0 0H570L200 900H0Z" fill="#370d3b" fill-opacity=".35"/>
  <path d="M760 0 1010 0 750 900 570 900Z" fill="url(#glass)" opacity=".20"/>
  <path d="M1050 0 1220 0 930 900 805 900Z" fill="url(#glass)" opacity=".17"/>
  <path d="M1400 0 1520 0 1250 900 1160 900Z" fill="url(#glass)" opacity=".17"/>
  <path d="M790 0 555 900M943 0 703 900M1360 0 1128 900" stroke="url(#prism)" stroke-width="3" opacity=".45"/>
  <path d="M0 670 470 570 1050 900H0Z" fill="#ec368f" opacity=".07"/>
  <path d="M960 0 1390 0 1120 170Z" fill="#6ff8ff" opacity=".12"/>
  <path d="M1280 900 1600 600V900Z" fill="#fe5c91" opacity=".15"/>
  <path d="M38 83 830 83 915 38 1562 38 1562 818 1518 862H38Z" fill="none" stroke="url(#prism)" stroke-width="4"/>
  <path d="M38 83 82 38H552M1562 818 1518 862H1060" fill="none" stroke="#fff8dc" stroke-width="5"/>
  <path d="M47 112H55V690H47ZM83 47H348V53H83Z" fill="#64edff"/>
  <path d="M1526 160H1534V675H1526ZM1260 847H1504V853H1260Z" fill="#ff70bc"/>
  <path d="M85 647H744" stroke="url(#prism)" stroke-width="6"/>
  <path d="M88 651H350" stroke="#fff4d1" stroke-width="2"/>
  <path d="M155 338 620 338 690 355 505 363 155 356Z" fill="url(#prism)" opacity=".7"/>
  <path d="M450 466 720 466 760 480 605 486 450 480Z" fill="url(#prism)" opacity=".5"/>
  <circle cx="1370" cy="175" r="230" fill="url(#light)" opacity=".55"/>
  <circle cx="815" cy="497" r="155" fill="url(#light)" opacity=".34"/>
  <g fill="#fffbef">
    <path d="M1275 96 1285 120 1309 130 1285 140 1275 164 1265 140 1241 130 1265 120Z"/>
    <path d="M1465 518 1473 537 1492 545 1473 553 1465 572 1457 553 1438 545 1457 537Z"/>
    <path d="M803 119 811 139 831 147 811 155 803 175 795 155 775 147 795 139Z"/>
    <path d="M1120 727 1125 740 1138 745 1125 750 1120 763 1115 750 1102 745 1115 740Z"/>
    <circle cx="1011" cy="94" r="4"/><circle cx="1510" cy="300" r="4"/>
    <circle cx="951" cy="751" r="3"/><circle cx="778" cy="390" r="3"/>
  </g>
  <path d="M1020 0 1320 0 930 135Z" fill="url(#prism)" opacity=".32"/>
  <path d="M1140 900 1600 590V650L1280 900Z" fill="url(#prism)" opacity=".23"/>
</svg>`;

const overlay = `data:image/svg+xml;base64,${Buffer.from(effects).toString("base64")}`;

export function renderSoulmateBanner({ artwork, avatarImage, champion, player, download }: {
  artwork: string;
  avatarImage: string;
  champion: string;
  player: string;
  download: boolean;
}) {
  const championName = champion.toUpperCase();
  const championSize = championName.length > 18 ? 82 : championName.length > 13 ? 98 : championName.length > 9 ? 119 : 154;
  const playerSize = player.length > 28 ? 35 : player.length > 19 ? 43 : 54;
  const prism = "linear-gradient(90deg, #ff568d 0%, #ffc276 27%, #fffbea 49%, #6df0ff 72%, #be81ff 100%)";
  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", position: "relative", backgroundColor: "#1d092a", color: "#fff8fb", fontFamily: "Montserrat", overflow: "hidden" }}>
      <img src={artwork} alt="" width={1600} height={900} style={{ position: "absolute", top: 0, left: 0, width: 1600, height: 900, objectFit: "cover" }} />
      <div style={{ display: "flex", position: "absolute", top: 0, left: 0, width: 1600, height: 900, backgroundImage: "linear-gradient(90deg, rgba(22,5,31,.98) 0%, rgba(27,7,38,.94) 28%, rgba(31,8,41,.78) 44%, rgba(32,8,43,.13) 72%, rgba(18,5,28,.08) 100%)" }} />
      <div style={{ display: "flex", position: "absolute", top: 0, left: 0, width: 1600, height: 900, backgroundImage: "linear-gradient(0deg, rgba(15,5,30,.66), transparent 27%, transparent 75%, rgba(15,5,30,.18))" }} />
      <img src={overlay} alt="" width={1600} height={900} style={{ position: "absolute", top: 0, left: 0, width: 1600, height: 900 }} />

      <div style={{ display: "flex", position: "absolute", top: 112, left: 94, alignItems: "center", gap: 17 }}>
        <div style={{ display: "flex", width: 18, height: 18, background: prism, transform: "rotate(45deg)" }} />
        <div style={{ display: "flex", fontSize: 26, fontWeight: 900, letterSpacing: 3 }}>GOLDEN SPATULA</div>
        <div style={{ display: "flex", width: 3, height: 28, marginLeft: 5, background: "#ffb1d8" }} />
        <div style={{ display: "flex", color: "#8cf7ff", fontSize: 22, fontWeight: 900, letterSpacing: 3 }}>PRISMATIC TOUR</div>
      </div>

      <div style={{ display: "flex", position: "absolute", top: 211, left: 94, padding: "9px 19px", border: "2px solid #ffbde6", borderRadius: 5, background: "rgba(229,58,144,.32)", color: "#fff1be", fontSize: 18, fontWeight: 700, letterSpacing: 5 }}>THE PRISM HAS CHOSEN</div>
      <div style={{ display: "flex", position: "absolute", top: 275, left: 88, fontFamily: "Bebas", fontSize: 120, fontWeight: 400, letterSpacing: 1, color: "#fff7f2", lineHeight: 1 }}>SOULMATE</div>
      <div style={{ display: "flex", position: "absolute", top: 374, left: 88, fontFamily: "Bebas", fontSize: 120, fontWeight: 400, letterSpacing: 1, color: "#fff7f2", lineHeight: 1 }}>CHAMPION</div>
      <div style={{ display: "flex", position: "absolute", top: 485, left: 95, width: 690, color: "#83f5ff", fontSize: 21, fontWeight: 800, letterSpacing: 6 }}>YOUR DESTINED MATCH</div>
      <div style={{ display: "flex", position: "absolute", top: 505, left: 89, maxWidth: 740, fontFamily: "Bebas", fontSize: championSize, fontWeight: 400, letterSpacing: 1, lineHeight: 1, color: "#ffe1f1" }}>{championName}</div>

      <div style={{ display: "flex", position: "absolute", top: 668, left: 92, width: 756, height: 143, padding: 3, background: prism, borderRadius: 20 }}>
        <div style={{ display: "flex", width: "100%", height: "100%", background: "linear-gradient(120deg, rgba(38,11,58,.98), rgba(83,16,71,.97) 52%, rgba(20,30,66,.97))", borderRadius: 17, alignItems: "center" }}>
          <div style={{ display: "flex", width: 112, height: 112, marginLeft: 17, borderRadius: 58, padding: 5, background: prism }}>
            <img src={avatarImage} alt="" width={102} height={102} style={{ width: 102, height: 102, borderRadius: 51, objectFit: "cover" }} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", marginLeft: 23, maxWidth: 560 }}>
            <div style={{ display: "flex", color: "#97faff", fontSize: 18, fontWeight: 900, letterSpacing: 5 }}>MATCHED PLAYER  /  DISCORD</div>
            <div style={{ display: "flex", marginTop: 4, fontSize: playerSize, fontWeight: 900, letterSpacing: -1, color: "#ffffff", lineHeight: 1.06 }}>{player.slice(0, 40)}</div>
          </div>
        </div>
      </div>

      <div style={{ display: "flex", position: "absolute", top: 697, right: 87, padding: "13px 19px", border: "2px solid #aefaff", borderRadius: 8, background: "rgba(29,7,53,.78)", color: "#fff4de", fontSize: 17, fontWeight: 900, letterSpacing: 3 }}>FATE SEALED</div>
      <div style={{ display: "flex", position: "absolute", bottom: 40, left: 92, fontSize: 17, fontWeight: 800, letterSpacing: 3, color: "#ffc9e9" }}>GOLDEN SPATULA  ×  PRISMATIC TOUR</div>
      <div style={{ display: "flex", position: "absolute", bottom: 40, right: 91, fontSize: 15, fontWeight: 700, letterSpacing: 2, color: "#dcfbff" }}>A MATCH WRITTEN IN THE PRISM</div>
    </div>,
    { width: 1600, height: 900, fonts: [
      { name: "Bebas", data: displayFont, weight: 400, style: "normal" },
      { name: "Montserrat", data: boldFont, weight: 700, style: "normal" },
    ], headers: {
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="golden-spatula-soulmate.png"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    } },
  );
}
