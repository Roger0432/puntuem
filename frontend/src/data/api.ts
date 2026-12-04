import type { AppData, SavedMatch, SavedPlayer } from "../../../backend/domain/contracts.ts";
import type { GameId } from "./games";
import type { ScoreGameMatch } from "../types/scoreGame";
import type { Player } from "../types/player";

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

export const getData = (signal?: AbortSignal) => request<AppData>("/data", { signal });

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

export function savePlayer(profile: Player, revision?: number) {
    return request<SavedPlayer>(revision ? `/players/${profile.id}` : "/players", {
        method: revision ? "PUT" : "POST",
        body: JSON.stringify(profile),
        headers: revision ? { "If-Match": `"${revision}"` } : {},
    });
}
