import { useEffect, useRef, useState } from "react";
import type { LibraryGame, LibraryGameInput } from "../../../../backend/domain/contracts.ts";
import type { Player } from "../../types/player";
import { EditIcon } from "../../components/EditIcon";
import { searchableName } from "../../data/searchableName";
import { ApiError, getLibrary, removeLibraryGame, saveLibraryGame } from "../../data/api";
import "./LibraryPage.css";

type Draft = LibraryGameInput & { revision?: number };

function LibraryEditor({ game, players, onSaved, onRemoved, onConflict, onClose }: {
    game: Draft;
    players: Player[];
    onSaved: (game: LibraryGame) => void;
    onRemoved: (id: string) => void;
    onConflict: () => void;
    onClose: () => void;
}) {
    const dialog = useRef<HTMLDialogElement>(null);
    const [name, setName] = useState(game.name);
    const [ownerIds, setOwnerIds] = useState(game.ownerIds);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        dialog.current?.showModal();
    }, []);

    async function apply(change: () => Promise<void>) {
        setBusy(true);
        setError("");
        try {
            await change();
            onClose();
        } catch (error) {
            setError((error as Error).message);
            if (error instanceof ApiError && error.status === 409) onConflict();
        } finally {
            setBusy(false);
        }
    }

    return (
        <dialog ref={dialog} className="library-dialog" aria-labelledby="library-editor-title"
            onCancel={(event) => { if (busy) event.preventDefault(); else onClose(); }}>
            <form className="library-form" onSubmit={(event) => {
                event.preventDefault();
                if (!name.trim() || busy) return;
                void apply(async () => onSaved(await saveLibraryGame({ id: game.id, name, ownerIds }, game.revision)));
            }}>
                <h2 id="library-editor-title">{game.revision ? "Edita el joc" : "Afegeix un joc"}</h2>
                <label className="library-name-field">Nom del joc
                    <input required maxLength={80} value={name} disabled={busy} onChange={(event) => setName(event.target.value)} />
                </label>
                <fieldset className="library-people" disabled={busy}>
                    <legend>Qui el té?</legend>
                    <div className="library-people-list divided-list">
                        {players.map((player) => (
                            <label key={player.id}>
                                <input type="checkbox" checked={ownerIds.includes(player.id)}
                                    onChange={(event) => {
                                        const checked = event.target.checked;
                                        setOwnerIds((ids) => checked ? [...ids, player.id] : ids.filter((id) => id !== player.id));
                                    }} />
                                <span>{player.name}</span>
                            </label>
                        ))}
                    </div>
                </fieldset>
                {error && <p className="error-message" role="alert">{error}</p>}
                <div className="library-editor-actions">
                    {game.revision && (
                        <button type="button" className="control danger" disabled={busy} onClick={() => {
                            const revision = game.revision;
                            if (!revision || !window.confirm(`Vols eliminar ${game.name} de la ludoteca?`)) return;
                            void apply(async () => {
                                await removeLibraryGame(game.id, revision);
                                onRemoved(game.id);
                            });
                        }}>Elimina</button>
                    )}
                    <button type="button" className="control secondary" disabled={busy} onClick={onClose}>Cancel·la</button>
                    <button type="submit" className="control primary" disabled={busy || !name.trim()}>
                        {busy ? "Desant…" : "Desa el joc"}
                    </button>
                </div>
            </form>
        </dialog>
    );
}

export function LibraryPage({ players }: { players: Player[] }) {
    const [games, setGames] = useState<LibraryGame[] | null>(null);
    const [editing, setEditing] = useState<Draft | null>(null);
    const [error, setError] = useState("");
    const [reload, setReload] = useState(0);
    const [ownerId, setOwnerId] = useState("");
    const [search, setSearch] = useState("");
    const sortedPlayers = players.toSorted((a, b) => a.name.localeCompare(b.name, "ca"));
    const owner = players.find((player) => player.id === ownerId);
    const query = searchableName(search);
    const visibleGames = games?.filter((game) =>
        (!owner || game.ownerIds.includes(owner.id)) && searchableName(game.name).includes(query))
        .sort((a, b) => Number(a.ownerIds.length === 0) - Number(b.ownerIds.length === 0) ||
            a.name.localeCompare(b.name, "ca")) ?? [];

    useEffect(() => {
        const controller = new AbortController();
        getLibrary(controller.signal).then((list) => {
            if (!controller.signal.aborted) {
                setGames(list);
                setError("");
            }
        }).catch((error: Error) => {
            if (!controller.signal.aborted) setError(error.message);
        });
        return () => controller.abort();
    }, [reload]);

    return (
        <section className="library-page" aria-labelledby="library-title">
            <header className="library-heading">
                <h1 id="library-title">Ludoteca</h1>
                <button className="control primary icon-add" type="button" disabled={!games} aria-label="Afegeix un joc"
                    onClick={() => setEditing({ id: crypto.randomUUID(), name: "", ownerIds: [] })}>
                    <span aria-hidden="true">+</span>
                </button>
            </header>
            <label className="library-search">
                <span className="visually-hidden">Cerca jocs pel nom</span>
                <input type="search" value={search} placeholder="Cerca pel nom del joc"
                    onChange={(event) => setSearch(event.target.value)} />
            </label>
            <label className="library-filter">
                <span>Filtra per jugador</span>
                <select value={owner?.id ?? ""} onChange={(event) => setOwnerId(event.target.value)}>
                    <option value="">Tots els jugadors</option>
                    {sortedPlayers.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}
                </select>
            </label>
            {error && (
                <div className="app-notice">
                    <p role="alert">{error}</p>
                    <button className="control secondary" type="button" onClick={() => setReload((count) => count + 1)}>
                        Torna-ho a provar
                    </button>
                </div>
            )}
            {!games && !error && <p role="status">S’està carregant la ludoteca…</p>}
            {games && visibleGames.length === 0 && <p className="library-empty" role="status">
                {query ? "No s’ha trobat cap joc." : owner ? `${owner.name} no té cap joc registrat.` : "Encara no hi ha cap joc a la ludoteca."}
            </p>}
            {visibleGames.length > 0 && (
                <ul className="library-list">
                    {visibleGames.map((game) => {
                        const owners = sortedPlayers.filter((player) => game.ownerIds.includes(player.id));
                        return (
                            <li className="library-game surface" key={game.id}
                                data-unowned={game.ownerIds.length === 0 ? true : undefined}>
                                <div>
                                    <h2>{game.name}</h2>
                                    <p>{owners.map((player) => player.name).join(" · ") || "Cap propietari assignat"}</p>
                                </div>
                                <button className="control secondary icon-edit" type="button" aria-label={`Edita ${game.name}`}
                                    onClick={() => setEditing(game)}><EditIcon /></button>
                            </li>
                        );
                    })}
                </ul>
            )}
            {editing && <LibraryEditor key={editing.id} game={editing} players={sortedPlayers}
                onSaved={(saved) => setGames((list) => [...(list ?? []).filter((item) => item.id !== saved.id), saved])}
                onRemoved={(id) => setGames((list) => list?.filter((item) => item.id !== id) ?? [])}
                onConflict={() => setReload((count) => count + 1)} onClose={() => setEditing(null)} />}
        </section>
    );
}
