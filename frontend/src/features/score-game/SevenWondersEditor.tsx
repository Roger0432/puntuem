import { useState } from "react";
import type { Player } from "../../types/player";
import type { ScoreRound } from "../../types/scoreGame";
import "./SevenWondersEditor.css";

function Calculator({ player, savedScore, onSave }: {
    player: Player; savedScore: number | null; onSave: (total: number) => void;
}) {
    const [total, setTotal] = useState(0);
    const [entry, setEntry] = useState("");
    const amount = /^\d+$/.test(entry) ? Number(entry) : NaN;
    const validAmount = Number.isSafeInteger(amount);
    const canAdd = validAmount && Number.isSafeInteger(total + amount);
    const canSubtract = validAmount && Number.isSafeInteger(total - amount);

    function apply(direction: 1 | -1) {
        const next = total + direction * amount;
        if (!validAmount || !Number.isSafeInteger(next)) return;
        setTotal(next);
        setEntry("");
    }

    return (
        <div className="calculator">
            <div className="calculator-total">
                <label htmlFor="calculator-total">Total de {player.name}</label>
                <output id="calculator-total" aria-live="polite">{total}</output>
                {savedScore !== null && <small>Total desat: {savedScore} pts</small>}
            </div>
            <form className="calculator-entry" onSubmit={(event) => {
                event.preventDefault();
                apply(1);
            }}>
                <button className="control secondary" type="button" disabled={!canSubtract}
                    aria-label="Resta punts" onClick={() => apply(-1)}>−</button>
                <input type="text" inputMode="numeric" maxLength={16} aria-label="Punts per sumar o restar"
                    placeholder="Punts" value={entry} onChange={(event) => setEntry(event.target.value)} />
                <button className="control secondary" type="submit" disabled={!canAdd} aria-label="Suma punts">+</button>
            </form>
            {entry !== "" && <p className={!canAdd && !canSubtract ? "error-message" : "calculator-hint"} role="status">
                {!canAdd && !canSubtract ? "Introdueix un nombre enter vàlid." : "Prem + o − per aplicar els punts."}
            </p>}
            <div className="calculator-actions">
                <button className="control secondary" type="button" disabled={total === 0 && !entry}
                    onClick={() => { setTotal(0); setEntry(""); }}>Reinicia</button>
                <button className="control primary" type="button" disabled={entry !== ""}
                    onClick={() => onSave(total)}>Desa el total</button>
            </div>
        </div>
    );
}

export function SevenWondersEditor({ players, round, onSave }: {
    players: Player[]; round: ScoreRound; onSave: (playerId: string, total: number) => void;
}) {
    const [selectedId, setSelectedId] = useState("");
    const player = players.find((item) => item.id === selectedId) ??
        players.find((item) => round.scores[item.id] == null) ?? players[0];
    if (!player) return null;
    const recorded = players.filter((item) => round.scores[item.id] != null).length;

    return (
        <section className="wonders-editor surface" aria-labelledby="wonders-editor-title">
            <div className="wonders-heading">
                <h2 id="wonders-editor-title">Puntuació final</h2>
                <span>{recorded}/{players.length} totals desats</span>
            </div>
            <label className="wonders-player">
                Jugador
                <select value={player.id} onChange={(event) => setSelectedId(event.target.value)}>
                    {players.map((item) => (
                        <option key={item.id} value={item.id}>
                            {item.name}{round.scores[item.id] != null ? " · desat" : ""}
                        </option>
                    ))}
                </select>
            </label>
            <Calculator key={player.id} player={player} savedScore={round.scores[player.id] ?? null}
                onSave={(total) => {
                    onSave(player.id, total);
                    setSelectedId(players.find((item) => item.id !== player.id && round.scores[item.id] == null)?.id ?? player.id);
                }} />
        </section>
    );
}
