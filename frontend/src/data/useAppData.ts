import { useEffect, useRef, useState } from "react";
import type { AppData, SavedMatch, TrashedMatch } from "../../../backend/domain/contracts.ts";
import type { GameId } from "./games";
import type { ScoreGameMatch } from "../types/scoreGame";
import { ApiError, getData, removeMatch, removePlayer, restoreMatch, saveMatch, savePlayer } from "./api";
import type { PlayerUpdate } from "../../../backend/domain/player.ts";

type SaveQueue = {
    saved: SavedMatch;
    desired: SavedMatch;
};

function key(gameId: GameId, id: string) {
    return `${gameId}/${id}`;
}

export function useAppData() {
    const [data, setData] = useState<AppData | null>(null);
    const [loadError, setLoadError] = useState("");
    const [saveError, setSaveError] = useState("");
    const [pendingMatches, setPendingMatches] = useState(0);
    const [loading, setLoading] = useState(true);
    const queues = useRef(new Map<string, SaveQueue>());
    const mutations = useRef(0);

    useEffect(() => {
        const controller = new AbortController();
        getData(controller.signal).then(setData).catch((error: Error) => {
            if (!controller.signal.aborted) setLoadError(error.message);
        }).finally(() => {
            if (!controller.signal.aborted) setLoading(false);
        });
        return () => controller.abort();
    }, []);

    async function refresh() {
        if (mutations.current || queues.current.size || loading) return;
        setLoading(true);
        setLoadError("");
        try {
            setData(await getData());
        } catch (error) {
            setLoadError((error as Error).message);
        } finally {
            setLoading(false);
        }
    }

    function replaceMatch(gameId: GameId, id: string, next?: SavedMatch) {
        setData((current) => {
            if (!current) return current;
            const matches = current.matches.filter((match) => match.id !== id || match.gameId !== gameId);
            return { ...current, matches: next ? [...matches, next] : matches };
        });
    }

    async function flush(queue: SaveQueue) {
        const { gameId, id } = queue.saved;
        try {
            let sent: SavedMatch;
            do {
                sent = queue.desired;
                const saved = await saveMatch(gameId, sent, queue.saved.revision);
                if (!("id" in saved)) throw new Error("No s'ha pogut desar la partida.");
                queue.saved = saved;
            } while (queue.desired !== sent);
            replaceMatch(gameId, id, queue.saved);
        } catch (error) {
            setSaveError((error as Error).message);
            replaceMatch(gameId, id, queue.saved);
            try {
                const fresh = await getData();
                replaceMatch(gameId, id, fresh.matches.find((match) => match.gameId === gameId && match.id === id));
            } catch {
                // Keep the last confirmed version if the refresh also fails.
            }
        } finally {
            queues.current.delete(key(gameId, id));
            setPendingMatches(queues.current.size);
        }
    }

    function updateMatch(match: SavedMatch, change: (current: ScoreGameMatch) => ScoreGameMatch) {
        if (loading) return;
        const matchKey = key(match.gameId, match.id);
        const running = queues.current.get(matchKey);
        const current = running?.desired ?? match;
        const desired = { ...current, ...change(current) };
        replaceMatch(match.gameId, match.id, desired);
        setSaveError("");
        if (running) {
            running.desired = desired;
        } else {
            const queue = { saved: match, desired };
            queues.current.set(matchKey, queue);
            setPendingMatches(queues.current.size);
            void flush(queue);
        }
    }

    async function createMatch(gameId: GameId, match: ScoreGameMatch) {
        mutations.current++;
        setSaveError("");
        try {
            const saved = await saveMatch(gameId, match);
            if ("id" in saved) return replaceMatch(gameId, saved.id, saved);
            const fresh = await getData();
            replaceMatch(gameId, match.id, fresh.matches.find((item) => item.gameId === gameId && item.id === match.id));
        } finally {
            mutations.current--;
        }
    }

    async function deleteMatch(match: SavedMatch) {
        if (queues.current.has(key(match.gameId, match.id))) {
            throw new Error("Espera que s'acabin de desar els canvis.");
        }
        mutations.current++;
        try {
            await removeMatch(match);
            replaceMatch(match.gameId, match.id);
        } finally {
            mutations.current--;
        }
    }

    async function recoverMatch(match: TrashedMatch) {
        mutations.current++;
        try {
            const saved = await restoreMatch(match);
            replaceMatch(saved.gameId, saved.id, saved);
        } finally {
            mutations.current--;
        }
    }

    function deletePlayer(id: string, revision: number) {
        return changePlayer(async () => {
            const removed = await removePlayer(id, revision);
            setData((current) => current && {
                ...current,
                players: current.players.filter((player) => player.id !== id),
                formerPlayers: [...current.formerPlayers, removed],
            });
        });
    }

    function editPlayer(player: PlayerUpdate, revision?: number) {
        return changePlayer(async () => {
            const saved = await savePlayer(player, revision);
            setData((current) => current && {
                ...current,
                players: [...current.players.filter((item) => item.id !== saved.id), saved],
            });
        });
    }

    async function changePlayer(change: () => Promise<void>) {
        mutations.current++;
        try {
            await change();
        } catch (error) {
            if (error instanceof ApiError && error.status === 409) {
                try {
                    const { players, formerPlayers } = await getData();
                    setData((current) => current && { ...current, players, formerPlayers });
                } catch {
                    // Show the original conflict to the user.
                }
            }
            throw error;
        } finally {
            mutations.current--;
        }
    }

    return {
        data, loading, loadError, saveError, pendingMatches, refresh, updateMatch,
        createMatch, deleteMatch, recoverMatch, editPlayer, deletePlayer,
    };
}

export type AppStore = ReturnType<typeof useAppData>;
