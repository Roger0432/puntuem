import { useState } from "react";
import { comparePlayers } from "../../../../backend/domain/player.ts";
import { getGameMode } from "../../../../backend/domain/games.ts";
import type { Game } from "../../data/games";
import { searchableName } from "../../data/searchableName";
import type { Player } from "../../types/player";
import type { ScoreGameMatch } from "../../types/scoreGame";
import { blankRound } from "./matchEditing";
import { initialSavings, getLoveLetterTarget, loveLetterMaxPlayers } from "./model";
import "./NewMatchPage.css";

export function PlayerPicker({ players, ids, onChange, maxPlayers = Infinity, disabled = false }: {
    players: Player[]; ids: string[]; onChange: (ids: string[]) => void; maxPlayers?: number; disabled?: boolean;
}) {
    const [search, setSearch] = useState("");
    const query = searchableName(search);
    const visible = players.filter((player) => searchableName(player.name).includes(query))
        .sort(comparePlayers);

    return (
        <div className="player-picker">
            <label className="player-filter">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" strokeLinecap="round" />
                </svg>
                <input type="search" aria-label="Cerca jugadors pel nom" placeholder="Cerca jugadors"
                    value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
            <ul className="divided-list">
                {visible.map((player) => {
                    const selected = ids.includes(player.id);
                    return (
                        <li key={player.id}>
                            <label className="player-pick">
                                <img src={player.avatar} alt="" loading="lazy" />
                                <span>{player.name}</span>
                                <input type="checkbox" checked={selected} disabled={disabled || (!selected && ids.length >= maxPlayers)}
                                    onChange={() => onChange(selected ? ids.filter((id) => id !== player.id) : [...ids, player.id])} />
                            </label>
                        </li>
                    );
                })}
            </ul>
            {!visible.length && <p role="status">{query ? "No s’ha trobat cap jugador." : "Encara no hi ha jugadors."}</p>}
        </div>
    );
}

export function NewMatchPage({ game, players, onStart }: {
    game: Game; players: Player[]; onStart: (match: ScoreGameMatch) => Promise<void>;
}) {
    const [ids, setIds] = useState<string[]>([]);
    const [starting, setStarting] = useState(false);
    const [error, setError] = useState("");
    const [draft, setDraft] = useState<ScoreGameMatch | null>(null);
    const loveLetter = game.id === "love-letter";
    const cuenta = game.id === "la-cuenta";
    const minPlayers = cuenta ? 3 : 2;
    const maxPlayers = cuenta ? 8 : loveLetter ? loveLetterMaxPlayers : Infinity;
    const canStart = ids.length >= minPlayers && ids.length <= maxPlayers;
    const target = loveLetter ? getLoveLetterTarget(ids.length) : undefined;
    const gameMode = getGameMode(game.id);

    async function start() {
        if (starting || !canStart) return;
        setStarting(true);
        setError("");
        const match: ScoreGameMatch = draft ?? {
            id: crypto.randomUUID(),
            createdAt: new Date().toISOString(),
            playerIds: ids,
            rounds: [blankRound(ids, gameMode === "skull-king")],
            ...(gameMode ? { gameMode } : {}),
        };
        setDraft(match);
        try {
            await onStart(match);
        } catch (error) {
            setError((error as Error).message);
        } finally {
            setStarting(false);
        }
    }

    return (
        <section className="new-match-page" aria-labelledby="setup-title">
            <header className="game-topline">
                <a className="control secondary match-back" href={`#${game.id}`} aria-label="Torna a les partides">←</a>
                <div>
                    <span>{game.name} · Nova partida</span>
                    <h1 id="setup-title">Tria els jugadors</h1>
                </div>
            </header>
            <PlayerPicker players={players} ids={ids} maxPlayers={maxPlayers} disabled={starting} onChange={(next) => {
                setIds(next);
                setDraft(null);
                setError("");
            }} />
            {players.length < minPlayers && <a className="control secondary" href="#jugadors">Afegeix jugadors</a>}
            <footer className="setup-actions">
                {error && <p className="error-message" role="alert">{error}</p>}
                <div role="status">
                    <strong>{ids.length} {ids.length === 1 ? "jugador" : "jugadors"}</strong>
                    <small>{cuenta ? (canStart ? initialSavings(ids.length) + " € per jugador" : "Entre 3 i 8 jugadors") : target ? `Objectiu de ${target} punts · Màxim 6` : loveLetter ? "Entre 2 i 6 jugadors" : "Mínim 2 jugadors"}</small>
                </div>
                <button type="button" className="control primary" disabled={starting || !canStart} onClick={() => void start()}>
                    {starting ? "Creant partida…" : "Comença la partida"}
                </button>
            </footer>
        </section>
    );
}
