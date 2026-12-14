import type { ScoreGameMatch, ScoreRound } from "../../types/scoreGame";
import { getAwardedRoundWinner, getLegacySkullKingRoundScore, getSkullKingRoundScore } from "./model.ts";

export function awardedScores(playerIds: string[], winner?: string, points: 1 | 2 = 1) {
    return Object.fromEntries(playerIds.map((id) => [id, winner ? (id === winner ? points : 0) : null]));
}

export function blankRound(playerIds: string[], skullKing: boolean): ScoreRound {
    const empty = Object.fromEntries(playerIds.map((id) => [id, null]));
    return {
        id: crypto.randomUUID(),
        scores: empty,
        ...(skullKing ? {
            skullKingPhase: "bids" as const,
            bids: Object.fromEntries(playerIds.map((id) => [id, 0])),
            bidHits: Object.fromEntries(playerIds.map((id) => [id, true])),
            bonuses: Object.fromEntries(playerIds.map((id) => [id, 0])),
        } : {}),
    };
}

export function shownBidHit(round: ScoreRound, id: string) {
    const bid = round.bids?.[id];
    const tricks = round.tricks?.[id];
    return round.bidHits?.[id] ?? (typeof tricks === "number" ? bid === tricks : true);
}

export function skullKingPhase(round: ScoreRound) {
    if (round.skullKingPhase) return round.skullKingPhase;
    // Older games stored scores only once a player had been marked.
    const scores = Object.values(round.scores);
    if (!scores.some(Number.isInteger)) return "bids";
    return scores.every(Number.isInteger) ? "complete" : "scores";
}

export function shownBonus(round: ScoreRound, id: string) {
    return round.bonuses?.[id] ?? ((round.capturedPirates?.[id] ?? 0) * 30 +
        (round.mermaidCapturedSkullKing?.[id] ? 50 : 0));
}

export function recalculateRound(round: ScoreRound, roundNumber: number, playerIds: string[]): ScoreRound {
    const phase = skullKingPhase(round);
    const bids = { ...round.bids };
    const bidHits = { ...round.bidHits };
    const scores = Object.fromEntries(playerIds.map((id) => {
        const bid = bids[id] ?? 0;
        bids[id] = bid;
        const tricks = round.tricks?.[id];
        if (phase === "bids") return [id, null];
        if (round.bidHits?.[id] === undefined && round.bonuses?.[id] == null && typeof tricks === "number") {
            return [id, getLegacySkullKingRoundScore(roundNumber, bid, tricks,
                round.capturedPirates?.[id] ?? 0, round.mermaidCapturedSkullKing?.[id] ?? false)];
        }
        bidHits[id] = shownBidHit(round, id);
        return [id, getSkullKingRoundScore(roundNumber, bid, bidHits[id], shownBonus(round, id))];
    }));
    return { ...round, skullKingPhase: phase, bids, bidHits, scores };
}

export function completeSkullKingRounds(match: ScoreGameMatch): ScoreGameMatch {
    const rounds = match.rounds.map((round, index) =>
        skullKingPhase(round) === "complete" && match.playerIds.every((id) => Number.isInteger(round.scores[id]))
            ? round : recalculateRound({ ...round, skullKingPhase: "complete" }, index + 1, match.playerIds),
    );
    return { ...match, rounds };
}

export function withPlayers(match: ScoreGameMatch, playerIds: string[]): ScoreGameMatch {
    const rounds = match.rounds.map((round, index) => {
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
            resized.skullKingPhase = skullKingPhase(round);
            resized.bidHits ??= {};
            for (const id of playerIds) if (!match.playerIds.includes(id)) resized.bidHits[id] = true;
            return recalculateRound(resized, index + 1, playerIds);
        }
        return resized;
    });
    return { ...match, playerIds, rounds };
}
