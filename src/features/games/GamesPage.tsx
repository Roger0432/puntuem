import type { Game } from "../../data/games";
import type { SavedMatch } from "../../../backend/domain/contracts.ts";
import { isMatchFinished } from "../score-game/model";
import "./GamesPage.css";

export function GamesPage({ games, matches }: { games: Game[]; matches: SavedMatch[] }) {
    return (
        <section className="games-panel" id="jocs" aria-labelledby="games-title">
            <header className="games-hero">
                <div className="hero-cards" aria-hidden="true"><i /><i /><i /></div>
                <h1 id="games-title">Què juguem?</h1>
                <p>Tria un joc i porta el marcador de la taula.</p>
            </header>
            <div className="games-grid">
                {games.map((game) => {
                    const open = matches.filter((match) =>
                        match.gameId === game.id && !isMatchFinished(match, game.scoreLimit),
                    ).length;
                    return (
                        <a className="game-card" data-game={game.id} href={`#${game.id}`} key={game.id}>
                            <img className="game-cover" src={game.cover} alt="" />
                            <div className="game-info">
                                <p>{game.category}</p>
                                <h2>{game.name}</h2>
                                {open > 0 && <span className="game-progress">{open} {open === 1 ? "partida en curs" : "partides en curs"}</span>}
                            </div>
                            <span className="game-arrow" aria-hidden="true">→</span>
                        </a>
                    );
                })}
            </div>
        </section>
    );
}
