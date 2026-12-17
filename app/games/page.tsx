import { currentPlayer } from "@/lib/games/identity";
import { matchChampion } from "@/lib/soulmate/champions";
import SoulmateClient from "./soulmate-client";
import "./soulmate.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Soulmate Champion | Golden Spatula Prismatic Tour" };

export default async function GamesPage() {
  const player = await currentPlayer();
  if (player) return <SoulmateClient player={player} champion={matchChampion(player.id)} />;
  return <main className="soulmate-shell soulmate-signin">
    <a className="soulmate-back" href="/#community-games">← Back to Community Games</a>
    <div className="soulmate-gate">
      <span className="soulmate-overline">GOLDEN SPATULA · PRISMATIC TOUR</span>
      <h1>Find your <em>soulmate champion.</em></h1>
      <p>Connect your Discord account to reveal your match and create a personalized champion banner with your Discord name and avatar.</p>
      <a className="soulmate-button" href="/api/games/auth/start?game=soulmate">CONNECT DISCORD TO REVEAL <span aria-hidden="true">↗</span></a>
      <small>Discord verifies your account. No additional name or password is needed.</small>
    </div>
  </main>;
}
