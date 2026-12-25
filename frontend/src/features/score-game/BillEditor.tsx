import { useState } from "react";
import type { Player } from "../../types/player";
import type { ScoreGameMatch, ScoreRound } from "../../types/scoreGame";
import { blankRound } from "./matchEditing";
import { billLeaders, billShares } from "./model";

export function BillEditor({ match, round, players, onSave }: {
    match: ScoreGameMatch; round: ScoreRound; players: Player[];
    onSave: (rounds: ScoreRound[]) => void;
}) {
    const ids = match.playerIds;
    const [amount, setAmount] = useState(String(round.bill ?? ""));
    const [payers, setPayers] = useState(ids.filter(id => round.scores[id] != null));
    const [winner, setWinner] = useState(round.tieWinner ?? "");
    const bill = Math.max(0, Number(amount));
    const valid = /^-?\d+$/.test(amount) && Number.isSafeInteger(bill) && payers.length > 0;
    const scores = billShares(ids, payers, bill);
    const rounds: ScoreRound[] = match.rounds.map(item => item.id === round.id ? { id: item.id, scores, bill } : item)
        .filter(item => item.bill !== undefined);
    const leaders = valid ? billLeaders({ ...match, rounds }) : [];
    const endsEarlier = leaders.length > 0 && billLeaders({ ...match, rounds: rounds.slice(0, -1) }).length > 0;
    const tie = leaders.length > 1;
    const canSave = valid && !endsEarlier && (!tie || leaders.includes(winner));

    function save() {
        if (!canSave) return;
        const last = rounds.length - 1;
        const saved = rounds.map((item, index) => index === last
            ? { ...item, tieWinner: tie ? winner : undefined } : item);
        onSave(leaders.length ? saved : [...saved, blankRound(ids, false)]);
    }

    return (
        <section>
            <label className="score-row">
                <strong>Total del compte (€)</strong>
                <input className="bill-input" type="text" inputMode="numeric" placeholder="0"
                    value={amount} onChange={event => { setAmount(event.target.value); setWinner(""); }} />
            </label>
            <p className="round-goal">Inclou les propines i els efectes de les cartes. Marca només qui paga.</p>
            <ul className="divided-list">
                {players.map(player => (
                    <li key={player.id}>
                        <label className="score-row">
                            <span className="score-player" style={{ cursor: "pointer" }}>
                                <input type="checkbox" checked={payers.includes(player.id)} onChange={event => {
                                    setPayers(event.target.checked ? [...payers, player.id] : payers.filter(id => id !== player.id));
                                    setWinner("");
                                }} />
                                <img src={player.avatar} alt="" /><strong>{player.name}</strong>
                            </span>
                            <strong>{valid && scores[player.id] != null ? scores[player.id] + " €" : "—"}</strong>
                        </label>
                    </li>
                ))}
            </ul>
            {valid && bill % payers.length !== 0 && <p className="round-goal">Cada part s’arrodoneix a l’euro superior.</p>}
            {endsEarlier ? <p role="alert">La partida acabaria abans. Elimina primer els comptes posteriors.</p>
                : tie && (
                    <label className="score-row">
                        Desempat · Qui porta més diners a sobre?
                        <select value={winner} onChange={event => setWinner(event.target.value)}>
                            <option value="">Tria qui guanya</option>
                            {players.filter(player => leaders.includes(player.id)).map(player =>
                                <option key={player.id} value={player.id}>{player.name}</option>)}
                        </select>
                    </label>
                )}
            <button type="button" className="control primary" disabled={!canSave} onClick={save}>
                {leaders.length ? "Finalitza la partida" : round.bill === undefined ? "Desa el compte" : "Desa els canvis"}
            </button>
        </section>
    );
}
