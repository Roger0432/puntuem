import { useEffect, useRef, useState } from "react";
import type { SavedPlayer } from "../../../../backend/domain/contracts.ts";
import type { Player, PlayerUpdate } from "../../../../backend/domain/player.ts";
import { EditIcon } from "../../components/EditIcon";
import { searchableName } from "../../data/searchableName";
import { encodePhoto, photoAccept } from "./profilePhoto";
import "./PlayersPage.css";

type SavePlayer = (player: PlayerUpdate, revision?: number) => Promise<void>;
type DeletePlayer = (id: string, revision: number) => Promise<void>;
type EditablePlayer = Player & { revision?: number };

function ProfileEditor({ player, onClose, onSave, onDelete }: {
    player: EditablePlayer; onClose: () => void; onSave: SavePlayer; onDelete: DeletePlayer;
}) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [name, setName] = useState(player.name);
    const [photo, setPhoto] = useState<string>();
    const [preparing, setPreparing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const busy = preparing || saving;
    const preview = photo ? `data:image/jpeg;base64,${photo}` : player.avatar;

    useEffect(() => {
        dialog.current?.showModal();
    }, []);

    async function choosePhoto(file: File) {
        setPreparing(true);
        setError("");
        try {
            setPhoto(await encodePhoto(file));
        } catch (error) {
            setError((error as Error).message);
        } finally {
            setPreparing(false);
        }
    }

    async function apply(change: () => Promise<void>) {
        if (busy) return;
        setSaving(true);
        setError("");
        try {
            await change();
            onClose();
        } catch (error) {
            setError((error as Error).message);
        } finally {
            setSaving(false);
        }
    }

    return (
        <dialog ref={dialog} className="profile-dialog" aria-labelledby="profile-editor-title"
            onCancel={(event) => { if (busy) event.preventDefault(); else onClose(); }}>
            <form className="profile-form" onSubmit={(event) => {
                event.preventDefault();
                if (name.trim()) void apply(() => onSave({ id: player.id, name, photo }, player.revision));
            }}>
                <h2 id="profile-editor-title">{player.revision ? "Edita el perfil" : "Nou jugador"}</h2>
                <div className="profile-photo-field">
                    <img src={preview} alt="Previsualització de la foto de perfil" />
                    <label className="profile-file control secondary">
                        {preparing ? "Preparant la foto…" : "Tria una foto"}
                        <input type="file" className="visually-hidden" accept={photoAccept} disabled={busy}
                            onChange={(event) => {
                                const file = event.currentTarget.files?.[0];
                                event.currentTarget.value = "";
                                if (file) void choosePhoto(file);
                            }} />
                    </label>
                </div>
                <label className="profile-name-field">
                    Nom
                    <input required maxLength={50} value={name} disabled={saving}
                        onChange={(event) => setName(event.target.value)} />
                </label>
                {error && <p role="alert" className="error-message">{error}</p>}
                <div className="profile-form-actions">
                    {player.revision && (
                        <button className="control danger" type="button" disabled={busy} onClick={() => {
                            const revision = player.revision;
                            if (!revision || !window.confirm(
                                `Vols eliminar el perfil de ${player.name}? S’eliminarà la foto i el jugador desapareixerà del rànquing i de la ludoteca. Les partides conservaran el nom i els punts.`,
                            )) return;
                            void apply(() => onDelete(player.id, revision));
                        }}>Elimina el jugador</button>
                    )}
                    <button className="control secondary" type="button" disabled={busy} onClick={onClose}>Cancel·la</button>
                    <button className="control primary" type="submit" disabled={busy || !name.trim()}>
                        {saving ? "Desant…" : "Desa el perfil"}
                    </button>
                </div>
            </form>
        </dialog>
    );
}

export function PlayersPage({ players, onViewPhoto, onSave, onDelete }: {
    players: SavedPlayer[];
    onViewPhoto: (player: Player) => void;
    onSave: SavePlayer;
    onDelete: DeletePlayer;
}) {
    const [editing, setEditing] = useState<EditablePlayer | null>(null);
    const [search, setSearch] = useState("");
    const query = searchableName(search);
    const visiblePlayers = players.filter((player) => searchableName(player.name).includes(query))
        .sort((first, second) =>
            Number(first.avatar === "/profile-photos/default.svg") - Number(second.avatar === "/profile-photos/default.svg") ||
            first.name.localeCompare(second.name, "ca"));

    return (
        <section className="players-page" id="jugadors" aria-labelledby="players-title">
            <header className="profiles-heading">
                <h1 id="players-title">Jugadors</h1>
                <button className="control primary icon-add" type="button" aria-label="Afegeix un jugador"
                    onClick={() => setEditing({ id: crypto.randomUUID(), name: "", avatar: "/profile-photos/default.svg" })}>
                    <span aria-hidden="true">+</span>
                </button>
            </header>
            <label className="players-search">
                <span className="visually-hidden">Cerca jugadors pel nom</span>
                <input type="search" value={search} placeholder="Cerca per nom"
                    onChange={(event) => setSearch(event.target.value)} />
            </label>
            <ul className="divided-list">
                {visiblePlayers.map((player) => (
                    <li className="profile-row" key={player.id}>
                        <button className="profile-portrait" type="button" onClick={() => onViewPhoto(player)}
                            aria-label={`Amplia la foto de ${player.name}`}>
                            <img src={player.avatar} alt="" loading="lazy" />
                        </button>
                        <span className="profile-name">{player.name}</span>
                        <button className="control secondary icon-edit" type="button" onClick={() => setEditing(player)}
                            aria-label={`Edita ${player.name}`}><EditIcon /></button>
                    </li>
                ))}
            </ul>
            {visiblePlayers.length === 0 && <p className="players-no-results" role="status">
                {query ? "No s’ha trobat cap jugador." : "Encara no hi ha jugadors."}
            </p>}
            {editing && <ProfileEditor key={editing.id} player={editing} onSave={onSave} onDelete={onDelete}
                onClose={() => setEditing(null)} />}
        </section>
    );
}
