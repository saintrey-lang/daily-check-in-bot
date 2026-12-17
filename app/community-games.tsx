import Image from "next/image";

const DISCORD_SERVER = "https://discord.com/channels/1293483684888055840";
const SCORE_CHANNEL = "https://discord.com/channels/1293483684888055840/1573345901513146448";

const games = [
  {
    number: "01",
    type: "WORD GAME",
    title: "Crossword",
    description: "Follow the clues, fill the grid, and see how many points you can score.",
    image: "/community-crossword.webp",
    alt: "Golden Spatula Crossword game artwork with Pengu and a crossword grid",
  },
  {
    number: "02",
    type: "PICTURE GAME",
    title: "Picture Puzzle",
    description: "Move the tiles into place to reveal the Golden Spatula artwork.",
    image: "/community-puzzle.webp",
    alt: "Golden Spatula Picture Puzzle game artwork with Pengu and puzzle pieces",
  },
] as const;

export default function CommunityGames() {
  return <div className="community-games">
    <section className="games-intro" aria-labelledby="games-title">
      <div className="games-intro-copy">
        <span className="eyebrow">GOLDEN SPATULA / PLAY TOGETHER</span>
        <h1 id="games-title">Community <em>Games</em><span aria-hidden="true"> ✦</span></h1>
        <p>Crossword and Picture Puzzle are ready inside our Discord Activity. Choose a game, continue your progress when you return, and share your score with the community.</p>
        <a className="games-main-link" href={DISCORD_SERVER} target="_blank" rel="noopener noreferrer">Open Golden Spatula Discord <span aria-hidden="true">↗</span></a>
      </div>
      <div className="games-intro-badge" aria-hidden="true"><span>✦</span><strong>PLAY<br />TOGETHER</strong><small>2 GAMES · DISCORD ACTIVITY</small></div>
    </section>

    <div className="games-section-heading"><div><span className="eyebrow">CHOOSE YOUR CHALLENGE</span><h2>Pick a game. Make your move.</h2></div><span>PLAY IN DISCORD</span></div>
    <div className="games-grid">
      {games.map((game) => <article className="games-card" key={game.number}>
        <div className="games-card-art"><Image src={game.image} alt={game.alt} fill sizes="(max-width: 760px) 100vw, 50vw" /><span className="games-card-number">{game.number} / 02</span></div>
        <div className="games-card-body"><span className="eyebrow">{game.type}</span><h3>{game.title}</h3><p>{game.description}</p>
          <a href={DISCORD_SERVER} target="_blank" rel="noopener noreferrer" aria-label={`Open Golden Spatula Discord to play ${game.title}`}>Open in Discord <span aria-hidden="true">↗</span></a>
        </div>
      </article>)}
    </div>

    <section className="games-howto" aria-labelledby="games-howto-title">
      <div><span className="eyebrow">HOW TO PLAY</span><h2 id="games-howto-title">The arcade opens in Discord.</h2><p>Use your Discord account to return to your saved game. First-time players link a Golden Spatula Game ID once.</p></div>
      <ol><li>Open the Golden Spatula server in Discord.</li><li>Open the App Launcher or Activities in a channel and select <strong>GOLDEN CREATOR</strong>.</li><li>Choose Crossword or Picture Puzzle and start playing.</li></ol>
      <div className="games-howto-links"><a href={DISCORD_SERVER} target="_blank" rel="noopener noreferrer">Go to Discord <span aria-hidden="true">↗</span></a><a href={SCORE_CHANNEL} target="_blank" rel="noopener noreferrer">View community scores <span aria-hidden="true">↗</span></a></div>
      <p className="games-access-note">Can't see the Activity? Ask a server moderator for access.</p>
    </section>
  </div>;
}
