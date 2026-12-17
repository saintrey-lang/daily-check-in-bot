"use client";

import { useEffect, useState } from "react";
import type { Player } from "@/lib/games/identity";
import type { SoulmateChampion } from "@/lib/soulmate/champions";

export default function SoulmateClient({ player, champion }: { player: Player; champion: SoulmateChampion }) {
  const [revealed, setRevealed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [shareRetry, setShareRetry] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState("");
  const [messageUrl, setMessageUrl] = useState("");
  const avatar = player.avatar
    ? `https://cdn.discordapp.com/avatars/${player.id}/${player.avatar}.png?size=128`
    : `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(player.id) >> 22n) % 6n)}.png`;

  useEffect(() => {
    if (!loaded || messageUrl) return;
    let active = true;
    setSharing(true);
    setShareError("");
    fetch("/api/soulmate/share", { method: "POST", cache: "no-store" }).then(async (response) => {
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not post to Discord.");
      if (active) setMessageUrl(result.messageUrl);
    }).catch((error) => { if (active) setShareError(error instanceof Error ? error.message : "Could not post to Discord."); })
      .finally(() => { if (active) setSharing(false); });
    return () => { active = false; };
  }, [loaded, shareRetry, messageUrl]);

  return <main className="soulmate-shell">
    <header className="soulmate-topbar"><a className="soulmate-back" href="/#community-games">← COMMUNITY GAMES</a><div className="soulmate-player"><img src={avatar} alt="" width="32" height="32" /><span>{player.name}</span><span className="soulmate-connected">CONNECTED</span></div></header>
    <section className="soulmate-heading"><span className="soulmate-overline">GOLDEN SPATULA / PRISMATIC TOUR</span><h1>Check Your <em>Soulmate Champion</em><span aria-hidden="true"> ✦</span></h1><p>Every prism has a counterpart. Yours is waiting to be revealed.</p></section>

    {!revealed ? <div className="soulmate-mystery"><div className="soulmate-mystery-glow" aria-hidden="true"><span>✧</span></div><div className="soulmate-mystery-copy"><span className="soulmate-overline">ONE DISCORD ID · ONE CHAMPION</span><h2>Who is your<br /><em>perfect match?</em></h2><p>Let the prism choose. Your result stays the same when you come back.</p><button className="soulmate-button" onClick={() => setRevealed(true)}>REVEAL MY SOULMATE <span aria-hidden="true">✦</span></button></div></div> : <section className="soulmate-reveal" aria-live="polite">
      <div className="soulmate-result-head"><div><span className="soulmate-overline">THE PRISM HAS CHOSEN</span><h2>{champion.name} <span aria-hidden="true">✦</span></h2><p>Your soulmate champion, matched to your Discord account.</p></div><span className="soulmate-result-seal">YOUR MATCH<br />IS REVEALED</span></div>
      <div className="soulmate-banner-frame">
        {!loaded && !failed && <div className="soulmate-loading" role="status">Creating your Prismatic Tour banner…</div>}
        {failed ? <div className="soulmate-loading soulmate-error" role="alert">The artwork could not load. Please try again.</div> : <img key={attempt} src={`/api/soulmate/banner?rev=3&v=${attempt}`} alt={`Prismatic Tour soulmate banner showing ${champion.name} with ${player.name}'s Discord name and avatar`} onLoad={() => setLoaded(true)} onError={() => setFailed(true)} style={{ opacity: loaded ? 1 : 0 }} />}
      </div>
      <div className="soulmate-actions">{failed ? <button className="soulmate-button" onClick={() => { setFailed(false); setLoaded(false); setAttempt(attempt + 1); }}>TRY AGAIN <span aria-hidden="true">↻</span></button> : loaded && <a className="soulmate-button" href="/api/soulmate/banner?download=1">DOWNLOAD MY BANNER <span aria-hidden="true">↓</span></a>}
        {sharing && <span className="soulmate-share-status" role="status">Sending your banner to Discord…</span>}
        {messageUrl && <a className="soulmate-discord-link" href={messageUrl} target="_blank" rel="noopener noreferrer">VIEW DISCORD POST ↗</a>}
        {shareError && <div className="soulmate-share-error" role="alert"><span>{shareError}</span><button onClick={() => setShareRetry(shareRetry + 1)}>RETRY DISCORD SHARE ↻</button></div>}
      </div>
      <p className="soulmate-share-note">Your banner is posted once to the community score channel with your Discord mention.</p>
    </section>}
    <footer className="soulmate-footer">GOLDEN SPATULA <span>✦</span> PRISMATIC TOUR</footer>
  </main>;
}
