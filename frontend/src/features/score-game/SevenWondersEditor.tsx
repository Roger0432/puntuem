import { useState } from "react";
import type { Player } from "../../types/player";
import type { ScoreRound } from "../../types/scoreGame";
import "./SevenWondersEditor.css";

const keypadDigits = ["7", "8", "9", "4", "5", "6", "1", "2", "3"];
const maxDigits = String(Number.MAX_SAFE_INTEGER).length;

function Calculator({ player, savedScore, onSave }: {
    player: Player; savedScore: number | null; onSave: (total: number) => void;
}) {
    const [total, setTotal] = useState(0);
    const [entry, setEntry] = useState("");
    const amount = Number(entry);
    const validAmount = entry !== "" && Number.isSafeInteger(amount);
    const canAdd = validAmount && Number.isSafeInteger(total + amount);
    const canSubtract = validAmount && Number.isSafeInteger(total - amount);

    function apply(direction: 1 | -1) {
        const next = total + direction * amount;
        if (!validAmount || !Number.isSafeInteger(next)) return;
        setTotal(next);
        setEntry("");
    }

    function enterDigit(digit: string) {
        setEntry((current) => {
            if (current === "0") return digit;
            return current.length < maxDigits ? current + digit : current;
        });
    }

    return (
        <div className="calculator">
            <div className="calculator-total">
                <label htmlFor="calculator-total">Total de {player.name}</label>
                <output id="calculator-total" aria-live="polite">{total}</output>
                {savedScore !== null && <small>Total desat: {savedScore} pts</small>}
            </div>
            <div className="calculator-entry">
                <button className="control secondary" type="button" disabled={!canSubtract}
                    aria-label="Resta punts" onClick={() => apply(-1)}>−</button>
                <output aria-label="Punts per aplicar" aria-live="polite">{entry || "0"}</output>
                <button className="control secondary" type="button" disabled={!canAdd}
                    aria-label="Suma punts" onClick={() => apply(1)}>+</button>
            </div>
            <div className="calculator-keypad" role="group" aria-label="Teclat numèric">
                {keypadDigits.map((digit) => (
                    <button className="control secondary" type="button" key={digit} onClick={() => enterDigit(digit)}>{digit}</button>
                ))}
                <button className="control secondary keypad-utility" type="button" aria-label="Esborra l’entrada"
                    disabled={entry === ""} onClick={() => setEntry("")}>C</button>
                <button className="control secondary" type="button" onClick={() => enterDigit("0")}>0</button>
                <button className="control secondary keypad-utility" type="button" aria-label="Esborra l’últim dígit"
                    disabled={entry === ""} onClick={() => setEntry((current) => current.slice(0, -1))}>⌫</button>
            </div>
            {entry !== "" && !canAdd && !canSubtract && <p className="error-message" role="status">Aquest valor és massa gran.</p>}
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
