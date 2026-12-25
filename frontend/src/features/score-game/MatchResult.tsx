import type { ReactNode } from "react";
import type { Game } from "../../data/games";
import type { Player } from "../../types/player";
import type { ScoreGameMatch } from "../../types/scoreGame";
import { getMatchTotals, getMatchWinners } from "./model";
import { MatchSummary } from "./MatchSummary";
import "./MatchResult.css";

export function MatchResult({ game, match, players, onReview, onViewPhoto, children }: {
    game: Game; match: ScoreGameMatch; players: Player[];
    onReview: () => void; onViewPhoto: (player: Player) => void; children: ReactNode;
}) {
    const winners = getMatchWinners(match, players, game.scoreLimit);
    const totals = getMatchTotals(match);
    const sevenWonders = game.id === "7-wonders";
    const bang = game.id === "bang";

    return (
        <section className="match-result" aria-labelledby="match-result-title">
            <header className="match-result-winners">
                <h2 id="match-result-title">{winners.length > 1 ? "Empat" : "Guanyador"}</h2>
                <ul>
                    {winners.map((player) => (
                        <li key={player.id}>
                            <button type="button" className="match-result-photo" onClick={() => onViewPhoto(player)}
                                aria-label={`Amplia la foto de ${player.name}`}>
                                <img src={player.avatar} alt="" />
                            </button>
                            <strong>{player.name}</strong>
                            {!bang && <span>{totals[player.id]} {game.id === "la-cuenta" ? "€" : totals[player.id] === 1 ? "punt" : "punts"}</span>}
                        </li>
                    ))}
                </ul>
            </header>
            {children}
            {!sevenWonders && !bang && <MatchSummary match={match} players={players} />}
            <button type="button" className="control secondary match-review" onClick={onReview}>
                {bang ? "Canvia el guanyador" : sevenWonders ? "Revisa les puntuacions" : "Revisa les rondes"}
            </button>
        </section>
    );
}
