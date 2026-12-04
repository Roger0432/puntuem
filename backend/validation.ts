import type { GameId } from "./domain/games.ts";
import type { ScoreGameMatch, ScoreRound } from "./domain/scoreGame.ts";

export function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isId(value: unknown): value is string {
    return typeof value === "string" && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) &&
        !Object.hasOwn(Object.prototype, value);
}

function isScoreRound(value: unknown, playerIds: string[]): value is ScoreRound {
    if (!isRecord(value) || !isId(value.id)) return false;
    const validMap = (map: unknown, validValue: (item: unknown) => boolean) =>
        isRecord(map) && Object.entries(map).every(([key, item]) =>
            playerIds.includes(key) && validValue(item),
        );
    const wholeNumber = (item: unknown) => item === null || Number.isSafeInteger(item);

    return validMap(value.scores, wholeNumber) &&
        ["bids", "bonuses", "tricks", "capturedPirates"].every((key) =>
            value[key] === undefined || validMap(value[key], wholeNumber),
        ) &&
        ["bidHits", "mermaidCapturedSkullKing"].every((key) =>
            value[key] === undefined || validMap(value[key], (item) => typeof item === "boolean"),
        );
}

export function parseMatch(value: unknown, gameId: GameId): ScoreGameMatch | null {
    if (!isRecord(value) || !isId(value.id) || typeof value.createdAt !== "string" ||
        !/^\d{4}-\d{2}-\d{2}T/.test(value.createdAt) || !Number.isFinite(Date.parse(value.createdAt)) ||
        !Array.isArray(value.playerIds) || value.playerIds.length < 2 ||
        !value.playerIds.every(isId) || new Set(value.playerIds).size !== value.playerIds.length ||
        !Array.isArray(value.rounds)) return null;

    const { id, createdAt, playerIds, rounds } = value;
    if (!rounds.every((round) => isScoreRound(round, playerIds)) ||
        new Set(rounds.map((round) => round.id)).size !== rounds.length ||
        (gameId === "skull-king" && rounds.length > 10)) return null;

    return { id, createdAt, playerIds, rounds, ...(gameId === "skull-king" ? { gameMode: gameId } : {}) };
}

export function parseProfile(value: unknown) {
    if (!isRecord(value) || typeof value.name !== "string" || typeof value.avatar !== "string") return null;
    const name = value.name.trim();
    const avatar = value.avatar.trim() || "/profile-photos/default.svg";
    if (!name || name.length > 50 || avatar.length > 1000) return null;
    if (/^\/profile-photos\/[\w.-]+\.(?:png|jpe?g|webp|svg)$/i.test(avatar)) return { name, avatar };
    try {
        const url = new URL(avatar);
        return url.protocol === "https:" && !url.username && !url.password ? { name, avatar } : null;
    } catch {
        return null;
    }
}
