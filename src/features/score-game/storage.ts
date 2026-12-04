import type { GameId } from "../../data/games";
import { parseMatch } from "../../../backend/validation.ts";

const oldKeys: Record<GameId, string> = {
    skyjo: "puntuem.skyjo.matches.v1",
    "toma-6": "puntuem.toma6.matches.v1",
    "skull-king": "puntuem.skull-king.matches.v1",
};

export function readLocalMatches() {
    const matches = [];
    let invalid = 0;
    for (const [gameId, key] of Object.entries(oldKeys) as [GameId, string][]) {
        try {
            const stored = window.localStorage.getItem(key);
            if (!stored) continue;
            const parsed: unknown = JSON.parse(stored);
            if (!Array.isArray(parsed)) {
                invalid++;
                continue;
            }
            for (const entry of parsed) {
                const match = parseMatch(entry, gameId);
                if (match) matches.push({ gameId, match });
                else invalid++;
            }
        } catch {
            invalid++;
        }
    }
    return { matches, invalid };
}
