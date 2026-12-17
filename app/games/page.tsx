import { currentPlayer } from "@/lib/games/identity";
import GameClient from "./game-client";
import "./games.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Christmas Arcade | Golden Spatula Prismatic Tour" };

export default async function GamesPage() {
  const player = await currentPlayer();
  if (player) return <GameClient playerName={player.name} discordId={player.id} />;
  return <main className="game-shell game-signin">
    <a className="game-back" href="/#community-games">← Back to Community Games</a>
    <div className="game-signin-card">
      <span className="overline">GOLDEN SPATULA · PRISMATIC TOUR</span>
      <h1>Play the <em>Christmas Arcade.</em></h1>
      <p>Connect your Discord account to save your Crossword and Picture Puzzle progress. Your holiday score card and Discord mention will appear in the community score channel.</p>
      <a className="game-connect" href="/api/games/auth/start">CONNECT DISCORD & PLAY →</a>
      <small>Discord verifies your account. No Game ID, name form, or password is required.</small>
    </div>
  </main>;
}
