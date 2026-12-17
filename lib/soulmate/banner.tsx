import { ImageResponse } from "next/og";

export function renderSoulmateBanner({ artwork, avatarImage, champion, player, download }: {
  artwork: string;
  avatarImage: string;
  champion: string;
  player: string;
  download: boolean;
}) {
  const championSize = champion.length > 16 ? 64 : champion.length > 11 ? 80 : 102;
  const playerSize = player.length > 25 ? 35 : player.length > 17 ? 42 : 51;
  const prism = "linear-gradient(90deg, #ffd4e5, #ffe6b7 30%, #baf7fa 60%, #dcbcff 85%, #f9c0db)";
  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", position: "relative", backgroundColor: "#1b102b", color: "#fff8fb", fontFamily: "sans-serif" }}>
      <img src={artwork} alt="" width={1600} height={900} style={{ position: "absolute", top: 0, left: 0, width: 1600, height: 900, objectFit: "cover" }} />
      <div style={{ display: "flex", position: "absolute", top: 0, left: 0, width: 1600, height: 900, backgroundImage: "linear-gradient(90deg, rgba(15,8,25,.99), rgba(31,12,43,.95) 30%, rgba(32,12,45,.63) 57%, rgba(15,8,25,.12) 100%)" }} />
      <div style={{ display: "flex", position: "absolute", left: 0, bottom: 0, width: 1600, height: 250, background: "linear-gradient(0deg, rgba(14,8,25,.85), rgba(14,8,25,0))" }} />
      <div style={{ display: "flex", position: "absolute", left: 60, top: 62, width: 1480, height: 776, border: "3px solid rgba(232,202,234,.82)", borderRadius: 24 }} />
      <div style={{ display: "flex", position: "absolute", left: 92, top: 90, width: 300, height: 5, background: prism }} />
      <div style={{ display: "flex", position: "absolute", left: 92, top: 808, width: 1400, height: 4, background: prism }} />
      <div style={{ display: "flex", position: "absolute", left: 95, top: 125, flexDirection: "column" }}>
        <div style={{ display: "flex", fontSize: 27, fontWeight: 800, letterSpacing: 2 }}>GOLDEN SPATULA</div>
        <div style={{ display: "flex", marginTop: 7, color: "#baf9f9", fontSize: 18, fontWeight: 700, letterSpacing: 7 }}>PRISMATIC TOUR</div>
      </div>
      <div style={{ display: "flex", position: "absolute", left: 95, top: 255, width: 390, height: 2, background: prism }} />
      <div style={{ display: "flex", position: "absolute", left: 95, top: 335, color: "#f3d2e9", fontSize: 21, fontWeight: 700, letterSpacing: 6 }}>THE PRISM HAS CHOSEN</div>
      <div style={{ display: "flex", position: "absolute", left: 89, top: 390, maxWidth: 1100, fontSize: championSize, fontWeight: 900, letterSpacing: -3, color: "#ffd7e5" }}>{champion.toUpperCase()}</div>
      <div style={{ display: "flex", position: "absolute", left: 96, top: 526, fontSize: 31, fontWeight: 800, letterSpacing: 3 }}>YOUR SOULMATE CHAMPION</div>
      <div style={{ display: "flex", position: "absolute", left: 95, top: 600, width: 475, height: 2, background: prism }} />
      <img src={avatarImage} alt="" width={116} height={116} style={{ position: "absolute", left: 95, top: 672, width: 116, height: 116, objectFit: "cover", borderRadius: 58, border: "5px solid #c8f7f5" }} />
      <div style={{ display: "flex", position: "absolute", left: 242, top: 693, color: "#bff6f6", fontSize: 17, fontWeight: 700, letterSpacing: 5 }}>MATCHED WITH</div>
      <div style={{ display: "flex", position: "absolute", left: 239, top: 730, maxWidth: 920, fontSize: playerSize, fontWeight: 800 }}>{player.slice(0, 40)}</div>
      <div style={{ display: "flex", position: "absolute", right: 95, bottom: 105, color: "#f5e8f1", fontSize: 17, fontWeight: 700, letterSpacing: 2 }}>A MATCH WRITTEN IN THE PRISM</div>
    </div>,
    { width: 1600, height: 900, headers: {
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="golden-spatula-soulmate.png"`,
      "Cache-Control": "private, max-age=600",
      "X-Content-Type-Options": "nosniff",
    } },
  );
}
