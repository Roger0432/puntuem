import { useState } from "react";
import type { SavedPlayer } from "../../../../backend/domain/contracts.ts";
import type { Player } from "../../types/player";
import "./PlayersPage.css";

export function PlayersPage({ players, onViewPhoto, onSave }: {
    players: SavedPlayer[];
    onViewPhoto: (player: Player) => void;
    onSave: (player: Player, revision?: number) => Promise<void>;
}) {
    const [draft, setDraft] = useState<(Player & { revision?: number }) | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const sorted = players.toSorted((first, second) => first.name.localeCompare(second.name, "ca"));

    function edit(player?: SavedPlayer) {
        setDraft(player ?? { id: crypto.randomUUID(), name: "", avatar: "" });
        setError("");
    }

    async function submit(event: React.FormEvent) {
        event.preventDefault();
        if (!draft || saving) return;
        setSaving(true);
        setError("");
        try {
            const { id, name, avatar, revision } = draft;
            await onSave({ id, name, avatar }, revision);
            setDraft(null);
        } catch (error) {
            setError((error as Error).message);
        } finally {
            setSaving(false);
        }
    }

    return (
        <section className="players-page" id="jugadors" aria-labelledby="players-title">
            <div className="section-heading">
                <h1 id="players-title">Jugadors</h1>
                <button className="control primary" disabled={saving} onClick={() => edit()} type="button">+ Afegeix</button>
            </div>
            {draft && (
                <form className="profile-form surface" onSubmit={(event) => void submit(event)}>
                    <h2>{draft.revision ? "Edita el perfil" : "Nou jugador"}</h2>
                    <label>Nom<input required maxLength={50} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
                    <label>Enllaç de la foto<input placeholder="https://…" maxLength={1000} value={draft.avatar} onChange={(event) => setDraft({ ...draft, avatar: event.target.value })} /></label>
                    {error && <p role="alert" className="error-message">{error}</p>}
                    <div className="profile-form-actions">
                        <button className="control secondary" type="button" disabled={saving} onClick={() => setDraft(null)}>Cancel·la</button>
                        <button className="control primary" type="submit" disabled={saving}>{saving ? "Desant…" : "Desa el perfil"}</button>
                    </div>
                </form>
            )}
            <ul className="players-list">
                {sorted.map((player) => (
                    <li className="player-management-row surface" key={player.id}>
                        <button className="profile-avatar" type="button" onClick={() => onViewPhoto(player)}
                            aria-label={`Amplia la foto de ${player.name}`}>
                            <img src={player.avatar} alt="" />
                        </button>
                        <span className="managed-player-name">{player.name}</span>
                        <button className="control secondary" type="button" disabled={saving}
                            onClick={() => { edit(player); window.scrollTo({ top: 0 }); }} aria-label={`Edita ${player.name}`}>Edita</button>
                    </li>
                ))}
            </ul>
        </section>
    );
}
