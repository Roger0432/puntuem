import { useEffect, useState } from "react";
import type { SavedMatch } from "../../../../backend/domain/contracts.ts";
import { getGameMode } from "../../../../backend/domain/games.ts";
import type { Game } from "../../data/games";
import type { AppStore } from "../../data/useAppData";
import type { Player } from "../../types/player";
import type { ScoreGameMatch, ScoreRound } from "../../types/scoreGame";
import { applySkullKingDefaults, awardedScores, blankRound, recalculateRound, shownBidHit, shownBonus, withPlayers } from "./matchEditing";
import {
    formatMatchDate, getAwardedRoundWinner, getLoveLetterRoundWinner, getLoveLetterTarget, getMatchTotals, getMatchWinners,
    isMatchFinished, loveLetterMaxPlayers
} from "./model";
import { MatchResult } from "./MatchResult";
import { SevenWondersEditor } from "./SevenWondersEditor";
import "./ScoreGamePage.css";

function PlayerPicker({ players, ids, onChange, maxPlayers = Infinity, disabled = false }: {
    players: Player[]; ids: string[]; onChange: (ids: string[]) => void; maxPlayers?: number; disabled?: boolean;
}) {
    return (
        <div className="player-picker">
            {players.map((player) => {
                const selected = ids.includes(player.id);
                return (
                    <button className="player-pick" type="button" aria-pressed={selected} key={player.id}
                        disabled={disabled || (!selected && ids.length >= maxPlayers)}
                        onClick={() => onChange(selected ? ids.filter((id) => id !== player.id) : [...ids, player.id])}>
                        <img src={player.avatar} alt="" />
                        <span>{player.name}</span>
                    </button>
                );
            })}
        </div>
    );
}

function NewMatch({ game, players, onStart }: { game: Game; players: Player[]; onStart: (id: string, match: ScoreGameMatch) => Promise<void> }) {
    const [ids, setIds] = useState<string[]>([]);
    const [starting, setStarting] = useState(false);
    const [error, setError] = useState("");
    const [draft, setDraft] = useState<ScoreGameMatch | null>(null);
    const loveLetter = game.id === "love-letter";
    const maxPlayers = loveLetter ? loveLetterMaxPlayers : Infinity;
    const canStart = ids.length >= 2 && ids.length <= maxPlayers;
    const target = loveLetter ? getLoveLetterTarget(ids.length) : undefined;
    const gameMode = getGameMode(game.id);

    async function start(event: React.FormEvent) {
        event.preventDefault();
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
            await onStart(match.id, match);
        } catch (error) {
            setError((error as Error).message);
        } finally {
            setStarting(false);
        }
    }

    return (
        <form className="setup-panel surface" onSubmit={(event) => void start(event)}>
            <h2>Nova partida</h2>
            <p>{target ? `Guanya qui arribi a ${target} punts.`
                : loveLetter ? "Tria entre 2 i 6 jugadors." : "Tria almenys dos jugadors."}</p>
            <PlayerPicker players={players} ids={ids} maxPlayers={maxPlayers} disabled={starting} onChange={(next) => {
                setIds(next);
                setDraft(null);
            }} />
            {error && <p className="error-message" role="alert">{error}</p>}
            <button type="submit" className="control primary" disabled={starting || !canStart}>
                {starting ? "Creant partida…" : `Comença amb ${ids.length} jugadors`}
            </button>
        </form>
    );
}

function ScoreInput({ player, value, onChange, label, step = 1, min = -Infinity, max = Infinity, compact = false }: {
    player: Player; value: number | null; onChange: (value: number | null) => void;
    label: string; step?: number; min?: number; max?: number; compact?: boolean;
}) {
    const [draft, setDraft] = useState<string | null>(null);
    const numericValue = value ?? 0;
    return (
        <div className="score-control">
            <button type="button" disabled={numericValue <= min}
                onClick={() => onChange(Math.min(max, Math.max(min, numericValue - step)))}
                aria-label={`Resta ${step} a ${player.name}, ${label}`}>−</button>
            <label className="score-value">
                {compact && <span aria-hidden="true">{label}</span>}
                <input type="text" inputMode="numeric" placeholder="—" aria-label={`${label} de ${player.name}`}
                    value={draft ?? value ?? ""} onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
                    onBlur={() => {
                        if (draft === null) return;
                        const text = draft.trim();
                        const number = Number(text);
                        if (text === "" && value !== null && min === -Infinity && step === 1) onChange(null);
                        if (/^-?\d+$/.test(text) && Number.isSafeInteger(number) && number !== value &&
                            number >= min && number <= max) {
                            onChange(number);
                        }
                        setDraft(null);
                    }} />
            </label>
            <button type="button" disabled={numericValue >= max}
                onClick={() => onChange(Math.max(min, numericValue + step))}
                aria-label={`Suma ${step} a ${player.name}, ${label}`}>+</button>
        </div>
    );
}

function RoundEditor({ players, round, number, mode, onChange, onViewPhoto }: {
    players: Player[]; round: ScoreRound; number: number; mode?: ScoreGameMatch["gameMode"];
    onChange: (change: (current: ScoreRound) => ScoreRound) => void;
    onViewPhoto: (player: Player) => void;
}) {
    const skullKing = mode === "skull-king";
    const loveLetter = mode === "love-letter";
    const bang = mode === "bang";
    const winnerOnly = loveLetter || bang;
    const awards = loveLetter ? [1, 2] as const : [1] as const;
    const playerIds = players.map((player) => player.id);
    const winner = winnerOnly ? getAwardedRoundWinner(round, playerIds, loveLetter) : undefined;
    return (
        <ul className="score-rows">
            {players.map((player) => {
                const { id } = player;
                const bid = round.bids?.[id] ?? 0;
                const hit = shownBidHit(round, id);
                return (
                    <li key={id} className={`score-row surface${skullKing ? " skull-row" : ""}`}
                        data-bid-result={skullKing && hit ? "hit" : undefined}
                        data-round-winner={winnerOnly && winner === id ? "true" : undefined}>
                        <button className="score-player" type="button" onClick={() => onViewPhoto(player)}
                            aria-label={`Amplia la foto de ${player.name}`}>
                            <img src={player.avatar} alt="" /><strong>{player.name}</strong>
                        </button>
                        {skullKing && <strong className="skull-round-points">{round.scores[id] ?? "—"} <small>pts</small></strong>}
                        {skullKing ? (
                            <div className="skull-controls">
                                <ScoreInput player={player} value={bid} label="Aposta" min={0} max={number} compact
                                    onChange={(value) => onChange((current) => {
                                        const previousHit = shownBidHit(current, id);
                                        return {
                                            ...current,
                                            bids: { ...current.bids, [id]: value ?? 0 },
                                            ...(previousHit !== undefined ? {
                                                bidHits: { ...current.bidHits, [id]: previousHit },
                                            } : {}),
                                        };
                                    })} />
                                <button className="hit-toggle" type="button" aria-label={`Encert de ${player.name}`}
                                    aria-pressed={hit ?? false}
                                    onClick={() => onChange((current) => ({
                                        ...current,
                                        bids: { ...current.bids, [id]: current.bids?.[id] ?? 0 },
                                        bidHits: { ...current.bidHits, [id]: !shownBidHit(current, id) },
                                    }))}>
                                    <span aria-hidden="true">Encert</span>
                                    {hit ? "Sí" : "No"}
                                </button>
                                <ScoreInput player={player} value={shownBonus(round, id)} label="Bonus" step={5} compact
                                    onChange={(value) => onChange((current) => ({
                                        ...current, bonuses: { ...current.bonuses, [id]: value ?? 0 },
                                    }))} />
                            </div>
                        ) : winnerOnly ? (
                            <div className="round-winner-actions">
                                {awards.map((points) => {
                                    const selected = winner === id && round.scores[id] === points;
                                    return (
                                        <button className="control secondary round-winner-button" type="button" key={points}
                                            aria-label={bang ? `Marca ${player.name} com a guanyador`
                                                : `Dona ${points === 1 ? "un punt" : "dos punts"} a ${player.name}`}
                                            aria-pressed={selected} onClick={() => {
                                                if (!selected) onChange((current) => ({
                                                    ...current, scores: awardedScores(playerIds, id, points),
                                                }));
                                            }}>
                                            {bang ? (selected ? "Guanyador" : "Guanya") : points === 1 ? "+1" : "+2"}
                                        </button>
                                    );
                                })}
                            </div>
                        ) : (
                            <ScoreInput player={player} value={round.scores[id] ?? null} label="Punts"
                                onChange={(value) => onChange((current) => ({
                                    ...current, scores: { ...current.scores, [id]: value },
                                }))} />
                        )}
                    </li>
                );
            })}
        </ul>
    );
}

function MatchStandings({ match, players }: { match: SavedMatch; players: Player[] }) {
    const totals = getMatchTotals(match);
    const highestWins = match.gameMode === "skull-king" || match.gameMode === "love-letter" ||
        match.gameMode === "7-wonders";
    const entries = players.map((player) => ({
        player,
        score: match.rounds.some((round) => typeof round.scores[player.id] === "number") ? totals[player.id] : null,
    })).sort((a, b) => {
        if (a.score === null) return b.score === null ? 0 : 1;
        if (b.score === null) return -1;
        return highestWins ? b.score - a.score : a.score - b.score;
    });
    const scored = entries.filter((entry) => entry.score !== null);
    const best = scored[0]?.score;
    const worst = scored.at(-1)?.score;
    return (
        <section className="match-standings" aria-labelledby="match-standings-title">
            <h2 id="match-standings-title">Classificació de la partida</h2>
            <ol>
                {entries.map(({ player, score }) => {
                    const place = score === null ? null : scored.findIndex((entry) => entry.score === score) + 1;
                    const state = score === null || best === worst ? undefined
                        : score === best ? "leader" : score === worst ? "last" : undefined;
                    return (
                        <li key={player.id} data-standing={state}>
                            <span className="standing-place">{place ?? "—"}</span>
                            <strong>{player.name}</strong>
                            <span className="standing-label">{state === "leader" ? "Al davant" : state === "last" ? "Al darrere" : ""}</span>
                            <strong>{score === null ? "—" : `${score} pts`}</strong>
                        </li>
                    );
                })}
            </ol>
        </section>
    );
}

function MatchEditor({ game, match, players, store, onBack, onViewPhoto }: {
    game: Game; match: SavedMatch; players: Player[]; store: AppStore; onBack: () => void;
    onViewPhoto: (player: Player) => void;
}) {
    const [selectedRound, setSelectedRound] = useState<string | null>(null);
    const [roster, setRoster] = useState<string[] | null>(null);
    const [error, setError] = useState("");
    const [deleting, setDeleting] = useState(false);
    const [reviewing, setReviewing] = useState(false);
    const skullKing = game.id === "skull-king";
    const loveLetter = game.id === "love-letter";
    const sevenWonders = game.id === "7-wonders";
    const bang = game.id === "bang";
    const usesRounds = !sevenWonders && !bang;
    const round = match.rounds.find((item) => item.id === selectedRound) ?? match.rounds.at(-1);
    const index = round ? match.rounds.indexOf(round) : -1;
    const finished = isMatchFinished(match, game.scoreLimit);
    if (reviewing && !finished) setReviewing(false);
    const showResult = finished && !reviewing;
    const participants = match.playerIds.flatMap((id) => players.find((player) => player.id === id) ?? []);
    const canAddRound = !finished && usesRounds && (!skullKing || match.rounds.length < game.scoreLimit);
    const canFinishSkullKing = !finished && skullKing && match.rounds.length === game.scoreLimit;
    const pendingRound = loveLetter && match.rounds.some((item) => !getLoveLetterRoundWinner(item, match.playerIds));
    const update = (change: (current: ScoreGameMatch) => ScoreGameMatch) => store.updateMatch(match, change);

    useEffect(() => {
        if (showResult) window.scrollTo({ top: 0, behavior: "instant" });
    }, [showResult]);

    function addRound() {
        const next = blankRound(match.playerIds, skullKing);
        update((current) => {
            if (isMatchFinished(current, game.scoreLimit) || (skullKing && current.rounds.length >= game.scoreLimit) ||
                (loveLetter && current.rounds.some((item) => !getLoveLetterRoundWinner(item, current.playerIds)))) return current;
            const scored = skullKing ? applySkullKingDefaults(current) : current;
            return { ...scored, rounds: [...scored.rounds, next] };
        });
        setSelectedRound(next.id);
        document.getElementById("round-controls")?.scrollIntoView({ block: "nearest" });
    }

    function removeRound() {
        if (!round || !window.confirm(`Vols eliminar la ronda ${index + 1}?`)) return;
        update((current) => {
            const remaining = current.rounds.filter((item) => item.id !== round.id);
            return {
                ...current,
                rounds: skullKing ? remaining.map((item, index) => recalculateRound(item, index + 1, current.playerIds)) : remaining,
            };
        });
        setSelectedRound(match.rounds[index - 1]?.id ?? match.rounds[index + 1]?.id ?? null);
    }

    async function remove() {
        if (deleting || !window.confirm("Vols eliminar aquesta partida i totes les seves rondes?")) return;
        setDeleting(true);
        setError("");
        try {
            await store.deleteMatch(match);
            onBack();
        } catch (error) {
            setError((error as Error).message);
        } finally {
            setDeleting(false);
        }
    }

    const heading = (
        <div className="game-topline">
            <button type="button" className="control secondary match-back" onClick={onBack} aria-label="Torna a les partides">
                <svg aria-hidden="true" viewBox="0 0 16 16" width="18" height="18" fill="none">
                    <path d="m10 3-5 5 5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
            </button>
            <h1>{game.name}</h1>
        </div>
    );

    if (showResult) {
        return (
            <section className="score-game-page match-editor">
                {heading}
                <MatchResult game={game} match={match} players={participants} onViewPhoto={onViewPhoto}
                    onReview={() => { setReviewing(true); window.scrollTo({ top: 0, behavior: "instant" }); }}>
                    {!bang && <MatchStandings match={match} players={participants} />}
                </MatchResult>
            </section>
        );
    }

    return (
        <section className="score-game-page match-editor">
            {heading}
            {usesRounds && <div className="round-controls" id="round-controls">
                {round ? (
                    <>
                        <button className="control secondary" type="button" aria-label="Ronda anterior" disabled={index === 0}
                            onClick={() => setSelectedRound(match.rounds[index - 1].id)}>←</button>
                        <select aria-label="Tria una ronda" value={round.id} onChange={(event) => setSelectedRound(event.target.value)}>
                            {match.rounds.map((item, position) => <option key={item.id} value={item.id}>Ronda {position + 1}</option>)}
                        </select>
                        <button className="control secondary" type="button" aria-label="Ronda següent" disabled={index === match.rounds.length - 1}
                            onClick={() => setSelectedRound(match.rounds[index + 1].id)}>→</button>
                    </>
                ) : <p>Encara no hi ha rondes.</p>}
            </div>}
            {sevenWonders && round && (
                <SevenWondersEditor players={participants} round={round} onSave={(playerId, total) => update((current) => ({
                    ...current,
                    rounds: current.rounds.map((item) => ({
                        ...item, scores: { ...item.scores, [playerId]: total },
                    })),
                }))} />
            )}

            {loveLetter && !finished && <p className="round-goal">Objectiu: {getLoveLetterTarget(match.playerIds.length)} punts.</p>}
            {bang && <h2 className="winner-picker-title">Qui ha guanyat?</h2>}
            {!sevenWonders && round && (
                <RoundEditor key={round.id} players={participants} round={round} number={index + 1} mode={match.gameMode}
                    onViewPhoto={onViewPhoto}
                    onChange={(change) => {
                        if (bang) setReviewing(false);
                        update((current) => ({
                            ...current,
                            rounds: current.rounds.map((item, position) => {
                                if (item.id !== round.id) return item;
                                const edited = change(item);
                                return skullKing ? recalculateRound(edited, position + 1, current.playerIds) : edited;
                            }),
                        }));
                    }} />
            )}
            {!bang && <MatchStandings match={match} players={participants} />}
            <details className="match-options surface">
                <summary>Opcions de la partida</summary>
                <div className="options-actions">
                    <button className="control secondary" type="button" onClick={() => setRoster(roster ? null : match.playerIds)}>Edita jugadors</button>
                    {usesRounds && round && <button className="control secondary" type="button" onClick={removeRound}>Elimina la ronda {index + 1}</button>}
                    <button className="control danger" type="button" disabled={deleting || store.pendingMatches > 0} onClick={() => void remove()}>Elimina partida</button>
                </div>
                {roster && (
                    <div className="roster-form">
                        <PlayerPicker players={players} ids={roster} onChange={setRoster}
                            maxPlayers={loveLetter ? loveLetterMaxPlayers : undefined} />
                        <button className="control primary" type="button" disabled={roster.length < 2}
                            onClick={() => { update((current) => withPlayers(current, roster)); setRoster(null); }}>Desa els jugadors</button>
                    </div>
                )}
                {error && <p className="error-message" role="alert">{error}</p>}
            </details>
            <div className="match-bottom">
                <span role="status">{store.pendingMatches ? "Desant…" : store.saveError ? "Revisa els canvis"
                    : finished ? "Partida acabada" : pendingRound ? "Marca qui ha guanyat les rondes pendents." : ""}</span>
                {canAddRound && <button className="control primary" type="button" onClick={addRound} disabled={pendingRound}>Següent ronda</button>}
                {canFinishSkullKing && <button className="control primary" type="button"
                    onClick={() => update(applySkullKingDefaults)}>Finalitza la partida</button>}
                {finished && <button className="control primary" type="button" onClick={() => setReviewing(false)}>Veure resultat</button>}
            </div>
        </section>
    );
}

export function ScoreGamePage({ game, store, activeId, onActiveChange, onViewPhoto }: {
    game: Game; store: AppStore; activeId: string | null; onActiveChange: (id: string | null) => void;
    onViewPhoto: (player: Player) => void;
}) {
    const [showSetup, setShowSetup] = useState(false);
    const data = store.data;
    const players = data?.players.toSorted((a, b) => a.name.localeCompare(b.name, "ca")) ?? [];
    const matches = data?.matches.filter((match) => match.gameId === game.id)
        .toSorted((a, b) => b.createdAt.localeCompare(a.createdAt)) ?? [];
    const active = matches.find((item) => item.id === activeId);
    const ongoing = matches.filter((match) => !isMatchFinished(match, game.scoreLimit));
    const completed = matches.filter((match) => isMatchFinished(match, game.scoreLimit));

    function openMatch(id: string | null) {
        onActiveChange(id);
        window.scrollTo({ top: 0, behavior: "instant" });
    }

    if (active) {
        return <MatchEditor key={active.id} game={game} match={active} players={players} store={store}
            onBack={() => openMatch(null)} onViewPhoto={onViewPhoto} />;
    }

    return (
        <section className="score-game-page">
            <div className="game-topline"><a className="control secondary" href="#jocs">← Jocs</a></div>
            <header className="game-heading">
                <img src={game.cover} alt="" />
                <h1>{game.name}</h1>
                <button className="control primary" type="button" disabled={!data} aria-expanded={showSetup}
                    onClick={() => setShowSetup((current) => !current)}>Nova partida</button>
            </header>
            {data && (
                <>
                    {showSetup && (
                        <NewMatch game={game} players={players} onStart={async (id, match) => {
                            await store.createMatch(game.id, match);
                            setShowSetup(false);
                            openMatch(id);
                        }} />
                    )}
                    {[{ label: "En curs", list: ongoing }, { label: "Historial", list: completed }].map(({ label, list }) => list.length > 0 && (
                        <section className="match-list" key={label}>
                            <h2>{label}</h2>
                            {list.map((match) => {
                                const winners = getMatchWinners(match, players, game.scoreLimit);
                                return (
                                    <button className="match-tile surface" type="button" key={match.id} onClick={() => openMatch(match.id)}>
                                        <span><strong>{formatMatchDate(match.createdAt)}</strong><small>{match.playerIds.map((id) => players.find((player) => player.id === id)?.name).filter(Boolean).join(" · ")}</small></span>
                                        <span className="tile-result">{winners.length ? winners.map((player) => player.name).join(" · ")
                                            : game.id === "bang" ? "Pendent"
                                            : game.id === "7-wonders"
                                                ? `${match.playerIds.filter((id) => match.rounds[0]?.scores[id] != null).length}/${match.playerIds.length} totals`
                                                : `${match.rounds.length} r.`} <span aria-hidden="true">→</span></span>
                                    </button>
                                );
                            })}
                        </section>
                    ))}
                </>
            )}
        </section>
    );
}
