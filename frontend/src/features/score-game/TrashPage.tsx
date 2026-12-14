import { useEffect, useState } from "react";
import type { TrashedMatch } from "../../../../backend/domain/contracts.ts";
import { getTrash } from "../../data/api";
import type { Game } from "../../data/games";
import type { Player } from "../../types/player";
import { formatMatchDate } from "./model";
import "./TrashPage.css";

export function TrashPage({ games, players, onRestore }: {
    games: Game[]; players: Player[]; onRestore: (match: TrashedMatch) => Promise<void>;
}) {
    const [matches, setMatches] = useState<TrashedMatch[] | null>(null);
    const [restoring, setRestoring] = useState<TrashedMatch | null>(null);
    const [restored, setRestored] = useState<TrashedMatch | null>(null);
    const [error, setError] = useState("");
    const [reload, setReload] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        getTrash(controller.signal).then((list) => {
            if (!controller.signal.aborted) setMatches(list);
        }).catch((error: Error) => {
            if (!controller.signal.aborted) setError(error.message);
        });
        return () => controller.abort();
    }, [reload]);

    async function restore(match: TrashedMatch) {
        setError("");
        setRestored(null);
        setRestoring(match);
        try {
            await onRestore(match);
            setMatches((list) => list?.filter((item) => item !== match) ?? []);
            setRestored(match);
        } catch (error) {
            setError((error as Error).message);
        } finally {
            setRestoring(null);
        }
    }

    return (
        <section className="trash-page" aria-labelledby="trash-title">
            <h1 id="trash-title">Paperera de partides</h1>
            {error && <div className="app-notice">
                <p className="error-message" role="alert">{error}</p>
                <button className="control secondary" onClick={() => {
                    setError("");
                    setMatches(null);
                    setReload((count) => count + 1);
                }}>Actualitza la paperera</button>
            </div>}
            {restored && <p className="trash-success" role="status">
                Partida recuperada. <a href={`#${restored.gameId}`}>Ves a {games.find((game) => game.id === restored.gameId)?.name} →</a>
            </p>}
            {!matches && !error && <p role="status">S’està carregant la paperera…</p>}
            {matches?.length === 0 && <p>La paperera és buida.</p>}
            <ul className="divided-list">
                {matches?.map((match) => {
                    const game = games.find((game) => game.id === match.gameId);
                    return (
                        <li key={`${match.gameId}/${match.id}`}>
                            <img src={game?.cover} alt="" />
                            <div>
                                <strong>{game?.name}</strong> · {formatMatchDate(match.createdAt)}
                                <p>{match.playerIds.map((id) => players.find((player) => player.id === id)?.name).filter(Boolean).join(" · ")}</p>
                                <small>Eliminada el {formatMatchDate(match.deletedAt)}</small>
                            </div>
                            <button type="button" className="control secondary" disabled={!!restoring}
                                aria-label={`Recupera la partida de ${game?.name} del ${formatMatchDate(match.createdAt)}`}
                                onClick={() => void restore(match)}>{restoring === match ? "Recuperant…" : "Recupera"}</button>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
