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
    const loveLetter = game.id === "love-letter";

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
                            <span>{totals[player.id]} {loveLetter ? "rondes guanyades" : "punts"}</span>
                        </li>
                    ))}
                </ul>
            </header>
            {children}
            {!sevenWonders && <MatchSummary match={match} players={players} />}
            <button type="button" className="control secondary match-review" onClick={onReview}>
                {sevenWonders ? "Revisa les puntuacions" : "Revisa les rondes"}
            </button>
        </section>
    );
}
