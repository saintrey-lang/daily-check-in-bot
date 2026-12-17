"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

export default function CommunityGames() {
  const [player, setPlayer] = useState<{ name: string } | null>(null);
  const [checked, setChecked] = useState(false);
  const [gameError, setGameError] = useState("");
  useEffect(() => {
    let live = true;
    setGameError(new URLSearchParams(window.location.search).get("gameError") || "");
    fetch("/api/games/auth/me", { cache: "no-store" }).then((response) => response.json()).then((data) => {
      if (live) { setPlayer(data.player || null); setChecked(true); }
    }).catch(() => { if (live) setChecked(true); });
    return () => { live = false; };
  }, []);
  const entry = player ? "/games" : "/api/games/auth/start?game=soulmate";
  return <div className="community-games">
    <section className="games-intro" aria-labelledby="games-title">
      <div className="games-intro-copy">
        <span className="eyebrow">GOLDEN SPATULA / PRISMATIC TOUR</span>
        <h1 id="games-title">Community <em>Games</em><span aria-hidden="true"> ✦</span></h1>
        <p>Who is your soulmate champion? Connect your Discord account and reveal a personalized Prismatic Tour banner. Your match is sent to Discord with your mention.</p>
        {gameError && <p className="games-auth-error" role="alert">{gameError}</p>}
        <a className="games-main-link" href={entry}>{player ? "CHECK MY SOULMATE CHAMPION" : checked ? "CONNECT DISCORD TO REVEAL" : "CHECKING DISCORD CONNECTION"} <span aria-hidden="true">↗</span></a>
      </div>
      <div className="games-intro-badge" aria-hidden="true"><span>✧</span><strong>FIND<br />YOUR MATCH</strong><small>ONE PRISM · ONE SOULMATE</small></div>
    </section>

    {player ? <>
      <div className="games-section-heading"><div><span className="eyebrow">YOUR NEXT ADVENTURE</span><h2>The prism knows your champion.</h2></div><span>PLAY ON THIS SITE</span></div>
      <article className="soulmate-feature">
        <div className="soulmate-feature-art"><Image src="/prismatic-tour-cover.webp" alt="Golden Spatula Prismatic Tour champions" fill sizes="(max-width: 760px) 100vw, 55vw" /></div>
        <div className="soulmate-feature-copy"><span className="eyebrow">✦ · PERSONALIZED CHAMPION REVEAL</span><h3>Check Your<br /><em>Soulmate Champion</em></h3><p>One match for your Discord identity. Reveal your champion, send the banner to the score channel with your mention, and download your own copy.</p><a href="/games">REVEAL MY CHAMPION <span aria-hidden="true">↗</span></a></div>
      </article>
    </> : <div className="games-locked" role="status"><span aria-hidden="true">✦</span><div><strong>{checked ? "Connect Discord to unlock the champion reveal" : "Checking your Discord connection…"}</strong><p>{checked ? "The game banner appears here once your Discord account is verified." : "Your champion reveal will be ready in a moment."}</p></div></div>}

    <section className="games-howto" aria-labelledby="games-howto-title">
      <div><span className="eyebrow">HOW IT WORKS</span><h2 id="games-howto-title">A match made in the prism.</h2><p>Your champion is linked to your verified Discord ID, so you can return and download the same banner again.</p></div>
      <ol><li>Connect your Discord account.</li><li>Reveal your soulmate champion.</li><li>Your banner posts to Discord with your mention. Download a copy to keep.</li></ol>
      <div className="games-howto-links"><a href={entry}>Check Your Soulmate Champion <span aria-hidden="true">↗</span></a></div>
    </section>
  </div>;
}
