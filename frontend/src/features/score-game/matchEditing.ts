import type { ScoreGameMatch, ScoreRound } from "../../types/scoreGame";
import { getAwardedRoundWinner, getLegacySkullKingRoundScore, getSkullKingRoundScore } from "./model";

export function awardedScores(playerIds: string[], winner?: string, points: 1 | 2 = 1) {
    return Object.fromEntries(playerIds.map((id) => [id, winner ? (id === winner ? points : 0) : null]));
}

export function blankRound(playerIds: string[], skullKing: boolean): ScoreRound {
    const empty = Object.fromEntries(playerIds.map((id) => [id, null]));
    return {
        id: crypto.randomUUID(),
        scores: empty,
        ...(skullKing ? {
            bids: Object.fromEntries(playerIds.map((id) => [id, 0])),
            bidHits: {},
            bonuses: Object.fromEntries(playerIds.map((id) => [id, 0])),
        } : {}),
    };
}

export function shownBidHit(round: ScoreRound, id: string) {
    const bid = round.bids?.[id];
    if (typeof bid !== "number") return undefined;
    const tricks = round.tricks?.[id];
    return round.bidHits?.[id] ?? (typeof tricks === "number" ? bid === tricks : undefined);
}

export function shownBonus(round: ScoreRound, id: string) {
    return round.bonuses?.[id] ?? ((round.capturedPirates?.[id] ?? 0) * 30 +
        (round.mermaidCapturedSkullKing?.[id] ? 50 : 0));
}

export function recalculateRound(round: ScoreRound, roundNumber: number, playerIds: string[]): ScoreRound {
    const scores = Object.fromEntries(playerIds.map((id) => {
        const bid = round.bids?.[id];
        const tricks = round.tricks?.[id];
        if (typeof bid !== "number") return [id, null];
        if (round.bidHits?.[id] === undefined && round.bonuses?.[id] == null && typeof tricks === "number") {
            return [id, getLegacySkullKingRoundScore(roundNumber, bid, tricks,
                round.capturedPirates?.[id] ?? 0, round.mermaidCapturedSkullKing?.[id] ?? false)];
        }
        const hit = shownBidHit(round, id);
        return [id, hit === undefined ? null : getSkullKingRoundScore(roundNumber, bid, hit, shownBonus(round, id))];
    }));
    return { ...round, scores };
}

export function applySkullKingDefaults(match: ScoreGameMatch): ScoreGameMatch {
    const rounds = match.rounds.map((round, index) => {
        const pending = match.playerIds.filter((id) => !Number.isInteger(round.scores[id]));
        if (!pending.length) return round;

        const bids = { ...round.bids };
        const bidHits = { ...round.bidHits };
        const scores = { ...round.scores };
        for (const id of pending) {
            bids[id] ??= 0;
            bidHits[id] = shownBidHit(round, id) ?? false;
            scores[id] = getSkullKingRoundScore(index + 1, bids[id], bidHits[id], shownBonus(round, id));
        }
        return { ...round, bids, bidHits, scores };
    });
    return { ...match, rounds };
}

export function withPlayers(match: ScoreGameMatch, playerIds: string[]): ScoreGameMatch {
    const rounds = match.rounds.map((round) => {
        if (match.gameMode === "love-letter" || match.gameMode === "bang") {
            const winner = getAwardedRoundWinner(round, match.playerIds, match.gameMode === "love-letter");
            const keptWinner = winner && playerIds.includes(winner) ? winner : undefined;
            const points = keptWinner && round.scores[keptWinner] === 2 ? 2 : 1;
            return { id: round.id, scores: awardedScores(playerIds, keptWinner, points) };
        }
        const scores = Object.fromEntries(playerIds.map((id) => [id, round.scores[id] ?? null]));
        const resized: ScoreRound = { id: round.id, scores };
        for (const field of ["bids", "bonuses", "tricks", "capturedPirates"] as const) {
            const values = round[field];
            if (values) resized[field] = Object.fromEntries(playerIds.flatMap((id) =>
                Object.hasOwn(values, id) ? [[id, values[id]]] : [],
            ));
        }
        for (const field of ["bidHits", "mermaidCapturedSkullKing"] as const) {
            const values = round[field];
            if (values) resized[field] = Object.fromEntries(playerIds.flatMap((id) =>
                Object.hasOwn(values, id) ? [[id, values[id]]] : [],
            ));
        }
        if (match.gameMode === "skull-king") {
            resized.bids ??= {};
            for (const id of playerIds) {
                if (!match.playerIds.includes(id)) resized.bids[id] = 0;
            }
        }
        return resized;
    });
    return { ...match, playerIds, rounds };
}
