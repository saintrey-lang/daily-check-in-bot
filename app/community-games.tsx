"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

const SCORE_CHANNEL = "https://discord.com/channels/1293483684888055840/1573345901513146448";

const games = [
  {
    number: "01",
    type: "WORD GAME",
    id: "crosswords",
    title: "Crossword",
    description: "Follow the clues, fill the grid, and see how many points you can score.",
    image: "/community-crossword.webp",
    alt: "Golden Spatula Crossword game artwork with Pengu and a crossword grid",
  },
  {
    number: "02",
    type: "PICTURE GAME",
    id: "puzzle",
    title: "Picture Puzzle",
    description: "Move the tiles into place to reveal the Golden Spatula artwork.",
    image: "/community-puzzle.webp",
    alt: "Golden Spatula Picture Puzzle game artwork with Pengu and puzzle pieces",
  },
] as const;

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
  return <div className="community-games">
    <section className="games-intro" aria-labelledby="games-title">
      <div className="games-intro-copy">
        <span className="eyebrow">GOLDEN SPATULA / PLAY TOGETHER</span>
        <h1 id="games-title">Community <em>Games</em><span aria-hidden="true"> ✦</span></h1>
        <p>Play Crossword and Picture Puzzle right here on the community site. Your Discord identity saves your progress, and each score becomes a Christmas Prismatic Tour card in Discord.</p>
        {gameError && <p className="games-auth-error" role="alert">{gameError}</p>}
        <a className="games-main-link" href={player ? "/games" : "/api/games/auth/start"}>{player ? `PLAY AS ${player.name.toUpperCase()}` : checked ? "CONNECT DISCORD & PLAY" : "PREPARING GAMES"} <span aria-hidden="true">↗</span></a>
      </div>
      <div className="games-intro-badge" aria-hidden="true"><span>❄</span><strong>PLAY<br />TOGETHER</strong><small>2 GAMES · CHRISTMAS ARCADE</small></div>
    </section>

    {player ? <>
      <div className="games-section-heading"><div><span className="eyebrow">CHOOSE YOUR CHALLENGE</span><h2>Pick a game. Make your move.</h2></div><span>PLAY ON THIS SITE</span></div>
      <div className="games-grid">
        {games.map((game) => <article className="games-card" key={game.number}>
          <div className="games-card-art"><Image src={game.image} alt={game.alt} fill sizes="(max-width: 760px) 100vw, 50vw" /><span className="games-card-number">{game.number} / 02</span></div>
          <div className="games-card-body"><span className="eyebrow">{game.type}</span><h3>{game.title}</h3><p>{game.description}</p>
            <a href={`/games?game=${game.id}`} aria-label={`Play ${game.title} on this site`}>Play {game.title} <span aria-hidden="true">↗</span></a>
          </div>
        </article>)}
      </div>
    </> : <div className="games-locked" role="status"><span aria-hidden="true">✦</span><div><strong>{checked ? "Connect Discord to unlock the games" : "Checking your Discord connection…"}</strong><p>{checked ? "Your Crossword and Picture Puzzle choices appear here after sign-in." : "Your games will appear as soon as your account is verified."}</p></div></div>}

    <section className="games-howto" aria-labelledby="games-howto-title">
      <div><span className="eyebrow">HOW TO PLAY</span><h2 id="games-howto-title">Your games live here.</h2><p>Sign in with Discord once. Your identity is verified automatically and your progress resumes when you return.</p></div>
      <ol><li>Connect your Discord account.</li><li>Choose Crossword or Picture Puzzle and play on the site.</li><li>Complete a game to send your holiday score card, score, and mention to Discord. Exit & Share sends your current points.</li></ol>
      <div className="games-howto-links"><a href={player ? "/games" : "/api/games/auth/start"}>Enter the Christmas Arcade <span aria-hidden="true">↗</span></a><a href={SCORE_CHANNEL} target="_blank" rel="noopener noreferrer">View community scores <span aria-hidden="true">↗</span></a></div>
    </section>
  </div>;
}
