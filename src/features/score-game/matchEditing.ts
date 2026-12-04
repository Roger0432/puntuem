import type { ScoreGameMatch, ScoreRound } from "../../types/scoreGame";
import { getLegacySkullKingRoundScore, getSkullKingRoundScore } from "./model";

export function blankRound(playerIds: string[], skullKing: boolean): ScoreRound {
    const empty = Object.fromEntries(playerIds.map((id) => [id, null]));
    return {
        id: crypto.randomUUID(),
        scores: empty,
        ...(skullKing ? {
            bids: { ...empty },
            bidHits: Object.fromEntries(playerIds.map((id) => [id, false])),
            bonuses: Object.fromEntries(playerIds.map((id) => [id, 0])),
        } : {}),
    };
}

export function shownBidHit(round: ScoreRound, id: string) {
    return round.bidHits?.[id] ?? (
        typeof round.tricks?.[id] === "number" && round.bids?.[id] === round.tricks[id]
    );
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
        return [id, getSkullKingRoundScore(roundNumber, bid, shownBidHit(round, id), shownBonus(round, id))];
    }));
    return { ...round, scores };
}

export function withPlayers(match: ScoreGameMatch, playerIds: string[]): ScoreGameMatch {
    const rounds = match.rounds.map((round) => {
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
        return resized;
    });
    return { ...match, playerIds, rounds };
}
