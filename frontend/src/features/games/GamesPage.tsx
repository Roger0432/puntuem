import type { Game } from "../../data/games";
import type { SavedMatch } from "../../../../backend/domain/contracts.ts";
import { isMatchFinished } from "../score-game/model";
import "./GamesPage.css";
function GameArrow() {
    return (
        <span className="game-arrow" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"
                strokeLinecap="round" strokeLinejoin="round">
                <path d="m9 5 7 7-7 7" />
            </svg>
        </span>
    );
}

export function GamesPage({ games, matches }: { games: Game[]; matches: SavedMatch[] }) {
    return (
        <section className="games-panel" id="jocs" aria-labelledby="games-title">
            <header className="games-intro">
                <h1 id="games-title">Marcador de jocs</h1>
                <p>Anota les puntuacions i consulta el rànquing.</p>
            </header>
            <div className="games-grid">
                {games.map((game) => {
                    const open = matches.filter((match) =>
                        match.gameId === game.id && !isMatchFinished(match, game.scoreLimit),
                    ).length;
                    return (
                        <a className="game-card" href={`#${game.id}`} key={game.id}>
                            <img className="game-cover" src={game.cover} alt="" />
                            <div className="game-info">
                                <h2>{game.name}</h2>
                                {open > 0 && <span className="game-progress">{open} {open === 1 ? "partida en curs" : "partides en curs"}</span>}
                            </div>
                            <GameArrow />
                        </a>
                    );
                })}
            </div>
        </section>
    );
}
