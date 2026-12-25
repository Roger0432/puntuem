import { getGameMode } from "./domain/games.ts";
import type { GameId } from "./domain/games.ts";
import type { LibraryGameInput } from "./domain/contracts.ts";
import { maxProfilePhotoBytes, maxProfilePhotoSide } from "./domain/player.ts";
import type { ScoreGameMatch, ScoreRound } from "./domain/scoreGame.ts";
import { billLeaders, billShares, getAwardedRoundWinner, getLoveLetterRoundWinner, getLoveLetterTarget } from "./domain/scoring.ts";

export function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isId(value: unknown): value is string {
    return typeof value === "string" && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value) &&
        !Object.hasOwn(Object.prototype, value);
}

export function getRevision(header: string | undefined) {
    const revision = Number(header?.match(/^"(\d+)"$/)?.[1]);
    return Number.isSafeInteger(revision) && revision > 0 && revision <= 2147483647 ? revision : null;
}

export function parseLibraryGame(value: unknown): LibraryGameInput | null {
    if (!isRecord(value) || !isId(value.id) || typeof value.name !== "string" ||
        !Array.isArray(value.ownerIds) || !value.ownerIds.every(isId) ||
        new Set(value.ownerIds).size !== value.ownerIds.length) return null;
    const name = value.name.trim();
    return name && name.length <= 80 ? { id: value.id, name, ownerIds: value.ownerIds } : null;
}
function isScoreRound(value: unknown, playerIds: string[]): value is ScoreRound {
    if (!isRecord(value) || !isId(value.id)) return false;
    const validMap = (map: unknown, validValue: (item: unknown) => boolean) =>
        isRecord(map) && Object.entries(map).every(([key, item]) =>
            playerIds.includes(key) && validValue(item),
        );
    const wholeNumber = (item: unknown) => item === null || Number.isSafeInteger(item);

    return validMap(value.scores, wholeNumber) &&
        (value.skullKingPhase === undefined || value.skullKingPhase === "bids" ||
            value.skullKingPhase === "scores" || value.skullKingPhase === "complete") &&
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
        (gameId !== "skull-king" && rounds.some((round) => round.skullKingPhase !== undefined)) ||
        (gameId === "skull-king" && rounds.length > 10) ||
        ((gameId === "7-wonders" || gameId === "bang") && rounds.length !== 1)) return null;

    if (gameId === "la-cuenta") {
        if (playerIds.length < 3 || playerIds.length > 8) return null;
        const match: ScoreGameMatch = { id, createdAt, playerIds, rounds, gameMode: gameId };
        const last = rounds.at(-1);
        for (const round of rounds) {
            const payers = playerIds.filter(key => round.scores[key] != null);
            if (round !== last && round.tieWinner !== undefined) return null;
            if (round.bill === undefined && !payers.length && round === last) continue;
            if (round.bill === undefined || !Number.isSafeInteger(round.bill) || round.bill < 0 || !payers.length) return null;
            const shares = billShares(playerIds, payers, round.bill);
            if (playerIds.some(key => shares[key] !== round.scores[key])) return null;
        }
        if (billLeaders({ ...match, rounds: rounds.slice(0, -1) }).length) return null;
        const leaders = billLeaders(match);
        if (leaders.length > 1 ? !leaders.includes(last?.tieWinner ?? "") : last?.tieWinner !== undefined) return null;
    }
    if (gameId === "love-letter" && (
        !getLoveLetterTarget(playerIds.length) ||
        rounds.some((round) => !playerIds.every((id) => round.scores[id] == null) &&
            !getLoveLetterRoundWinner(round, playerIds))
    )) return null;
    if (gameId === "bang" && !playerIds.every((id) => rounds[0].scores[id] == null) &&
        !getAwardedRoundWinner(rounds[0], playerIds)) return null;

    const gameMode = getGameMode(gameId);
    return { id, createdAt, playerIds, rounds, ...(gameMode ? { gameMode } : {}) };
}

function isProfileJpeg(photo: Buffer) {
    if (photo.length < 5 || photo.length > maxProfilePhotoBytes ||
        photo[0] !== 0xff || photo[1] !== 0xd8 || photo[2] !== 0xff ||
        photo.at(-2) !== 0xff || photo.at(-1) !== 0xd9) return false;

    // Find the baseline or progressive frame header before the compressed pixels.
    let offset = 2;
    while (offset + 3 < photo.length && photo[offset] === 0xff) {
        while (photo[offset] === 0xff) offset++;
        const marker = photo[offset++];
        if (marker === 0xda || marker === 0xd9 || offset + 2 > photo.length) return false;
        const length = photo.readUInt16BE(offset);
        if (length < 2 || offset + length > photo.length) return false;
        if (marker === 0xc0 || marker === 0xc2) {
            if (length < 8) return false;
            const height = photo.readUInt16BE(offset + 3);
            const width = photo.readUInt16BE(offset + 5);
            return Math.min(width, height) >= 1 && Math.max(width, height) <= maxProfilePhotoSide;
        }
        offset += length;
    }
    return false;
}

export function parseProfile(value: unknown) {
    if (!isRecord(value) || typeof value.name !== "string") return null;
    const name = value.name.trim();
    if (!name || name.length > 50) return null;

    if (value.photo !== undefined) {
        if (typeof value.photo !== "string" || value.photo.length > Math.ceil(maxProfilePhotoBytes / 3) * 4 ||
            value.photo.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value.photo)) return null;
        const photo = Buffer.from(value.photo, "base64");
        if (!isProfileJpeg(photo)) return null;
        return { name, avatar: null, photo };
    }

    if (value.avatar === undefined) return { name, avatar: null, photo: null };
    if (typeof value.avatar !== "string") return null;
    const avatar = value.avatar.trim() || "/profile-photos/default.svg";
    if (avatar.length > 1000) return null;
    if (/^\/profile-photos\/[\w.-]+\.(?:png|jpe?g|webp|svg)$/i.test(avatar)) return { name, avatar, photo: null };
    try {
        const url = new URL(avatar);
        return url.protocol === "https:" && !url.username && !url.password ? { name, avatar, photo: null } : null;
    } catch {
        return null;
    }
}
