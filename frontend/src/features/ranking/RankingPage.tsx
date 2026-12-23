import { useState } from "react";
import type { SavedMatch } from "../../../../backend/domain/contracts.ts";
import type { Game } from "../../data/games";
import { getGlobalRanking } from "./model";
import type { Player } from "../../types/player";
import "./RankingPage.css";

type RankingPageProps = {
    players: Player[];
    games: Game[];
    matches: SavedMatch[];
    onViewPhoto: (player: Player) => void;
};

export function RankingPage({ players: allPlayers, games, matches, onViewPhoto }: RankingPageProps) {
    const [gameId, setGameId] = useState("");
    const { rankedPlayers: players, wins } = getGlobalRanking(allPlayers, games,
        gameId ? matches.filter((match) => match.gameId === gameId) : matches);
    const first = players[0];
    const high = first ? wins[first.id] : 0;
    const number = new Intl.NumberFormat("ca");

    return (
        <section className="ranking-page" id="ranking" aria-labelledby="ranking-title">
            <header className="ranking-heading">
                <h1 id="ranking-title">Rànquing</h1>
                <p>Victòries en partides acabades</p>
                <select aria-label="Rànquing per joc" value={gameId} onChange={(event) => setGameId(event.target.value)}>
                    <option value="">General · Tots els jocs</option>
                    {games.map((game) => <option key={game.id} value={game.id}>{game.name}</option>)}
                </select>
            </header>
            {high === 0 && <p className="ranking-empty">Encara no s’ha acabat cap partida.</p>}
            {players.length > 0 && (
                <ol className="divided-list" aria-label="Classificació per victòries">
                    {players.map((player) => {
                        const winsCount = wins[player.id];
                        const position = players.findIndex((entry) => wins[entry.id] === winsCount) + 1;
                        return (
                            <li className="ranking-entry" key={player.id} data-podium={high > 0 && position <= 3 ? position : undefined}>
                                <span className="rank-place">{high === 0 ? "—" : position}</span>
                                <button className="rank-photo" type="button" onClick={() => onViewPhoto(player)}
                                    aria-label={`Amplia la foto de ${player.name}`}>
                                    <img src={player.avatar} alt="" loading="lazy" />
                                </button>
                                <span className="rank-name">{player.name}</span>
                                <strong className="rank-wins">{number.format(winsCount)}
                                    <span className="visually-hidden"> {winsCount === 1 ? "victòria" : "victòries"}</span>
                                </strong>
                                <span className="rank-bar" aria-hidden="true">
                                    {high > 0 && <span style={{ width: `${winsCount / high * 100}%` }} />}
                                </span>
                            </li>
                        );
                    })}
                </ol>
            )}
        </section>
    );
}
