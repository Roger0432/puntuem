import type { AppData, LibraryGame, LibraryGameInput, SavedMatch, SavedPlayer, TrashedMatch } from "../../../backend/domain/contracts.ts";
import type { GameId } from "./games";
import type { ScoreGameMatch } from "../types/scoreGame";
import type { Player, PlayerUpdate } from "../../../backend/domain/player.ts";

const baseUrl = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

export class ApiError extends Error {
    readonly status: number;

    constructor(message: string, status: number) {
        super(message);
        this.status = status;
    }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
    let response: Response;
    try {
        response = await fetch(`${baseUrl}/api${path}`, {
            ...init,
            signal: init?.signal ?? AbortSignal.timeout(15000),
            headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers },
        });
    } catch (error) {
        if (init?.signal?.aborted) throw error;
        throw new Error("No s'ha pogut connectar amb el servidor. Torna-ho a provar.", { cause: error });
    }
    if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new ApiError(error?.error ?? "El servidor no ha pogut completar l'acció.", response.status);
    }
    if (response.status === 204) return undefined as T;
    if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error("El servidor de partides encara no està configurat.");
    }
    return response.json();
}

function withAvatarOrigin(player: SavedPlayer) {
    return player.avatar.startsWith("/api/") ? { ...player, avatar: baseUrl + player.avatar } : player;
}

export const gameRequestFormUrl = baseUrl + "/api/game-requests";

export function requestGame(name: string, game: string) {
    return request<void>("/game-requests", { method: "POST", body: JSON.stringify({ name, game }) });
}

export async function getData(signal?: AbortSignal) {
    const data = await request<AppData>("/data", { signal });
    return { ...data, players: data.players.map(withAvatarOrigin), formerPlayers: data.formerPlayers ?? [] };
}

export function saveMatch(gameId: GameId, match: ScoreGameMatch, revision?: number) {
    return request<SavedMatch | { imported: false }>(`/games/${gameId}/matches/${match.id}`, {
        method: "PUT",
        body: JSON.stringify(match),
        headers: revision === undefined ? { "If-None-Match": "*" } : { "If-Match": `"${revision}"` },
    });
}

export function removeMatch(match: SavedMatch) {
    return request<void>(`/games/${match.gameId}/matches/${match.id}`, {
        method: "DELETE",
        headers: { "If-Match": `"${match.revision}"` },
    });
}

export function getTrash(signal: AbortSignal) {
    return request<TrashedMatch[]>("/trash", { signal });
}

export function purgeMatch(match: TrashedMatch) {
    return request<void>(`/trash/${match.gameId}/${match.id}`, {
        method: "DELETE",
        headers: { "If-Match": `"${match.revision}"` },
    });
}

export function restoreMatch(match: TrashedMatch) {
    return request<SavedMatch>(`/games/${match.gameId}/matches/${match.id}/restore`, {
        method: "POST",
        headers: { "If-Match": `"${match.revision}"` },
    });
}

export function removePlayer(id: string, revision: number) {
    return request<Player>(`/players/${id}`, { method: "DELETE", headers: { "If-Match": `"${revision}"` } });
}

export async function savePlayer(profile: PlayerUpdate, revision?: number) {
    const saved = await request<SavedPlayer>(revision ? `/players/${profile.id}` : "/players", {
        method: revision ? "PUT" : "POST",
        body: JSON.stringify(profile),
        headers: revision ? { "If-Match": `"${revision}"` } : {},
    });
    return withAvatarOrigin(saved);
}

export function libraryCoverUrl(game: LibraryGame) {
    return `${baseUrl}/api/library/${game.id}/cover?v=${game.revision}`;
}

export function getLibrary(signal?: AbortSignal) {
    return request<LibraryGame[]>("/library", { signal });
}

export function saveLibraryGame(game: LibraryGameInput, revision?: number) {
    return request<LibraryGame>(revision ? `/library/${game.id}` : "/library", {
        method: revision ? "PUT" : "POST",
        headers: revision ? { "If-Match": `"${revision}"` } : {},
        body: JSON.stringify(game),
    });
}

export function removeLibraryGame(id: string, revision: number) {
    return request<void>(`/library/${id}`, { method: "DELETE", headers: { "If-Match": `"${revision}"` } });
}
