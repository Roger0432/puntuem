import type { Player } from "./player.ts";
import type { ScoreGameMatch, ScoreRound } from "./scoreGame.ts";

const loveLetterTargets = [6, 5, 4, 3, 3];
export const loveLetterMaxPlayers = loveLetterTargets.length + 1;

export function getLoveLetterTarget(playerCount: number): number | undefined {
    return loveLetterTargets[playerCount - 2];
}

export function getAwardedRoundWinner(round: ScoreRound, playerIds: string[], allowDouble = false): string | undefined {
    const winners = playerIds.filter((id) => round.scores[id] === 1 || (allowDouble && round.scores[id] === 2));
    if (winners.length !== 1 || !playerIds.every((id) => id === winners[0] || round.scores[id] === 0)) {
        return undefined;
    }
    return winners[0];
}

export function getLoveLetterRoundWinner(round: ScoreRound, playerIds: string[]) {
    return getAwardedRoundWinner(round, playerIds, true);
}

function getBangWinner(match: ScoreGameMatch) {
    return match.rounds.length === 1 && match.playerIds.length >= 2
        ? getAwardedRoundWinner(match.rounds[0], match.playerIds) : undefined;
}

function getLoveLetterWinner(match: ScoreGameMatch) {
    const target = getLoveLetterTarget(match.playerIds.length);
    if (!target) return undefined;
    const wins = new Map<string, number>();
    for (const round of match.rounds) {
        const winner = getLoveLetterRoundWinner(round, match.playerIds);
        if (!winner) return undefined;
        const total = (wins.get(winner) ?? 0) + (round.scores[winner] ?? 0);
        if (total >= target) return winner;
        wins.set(winner, total);
    }
    return undefined;
}

export function initialSavings(count: number) {
    return 600 + 100 * count;
}

// A null share means the player was exempt, even when the bill was zero.
export function billShares(ids: string[], payers: string[], amount: number): ScoreRound["scores"] {
    const share = payers.length ? Math.ceil(Math.max(0, amount) / payers.length) : 0;
    return Object.fromEntries(ids.map(id => [id, payers.includes(id) ? share : null]));
}

export function billLeaders(match: ScoreGameMatch) {
    const totals = getMatchTotals(match);
    if (!Object.values(totals).some(value => value <= 0)) return [];
    const best = Math.max(...Object.values(totals));
    return match.playerIds.filter(id => totals[id] === best);
}

export function getMatchTotals(match: ScoreGameMatch): Record<string, number> {
    if (match.gameMode === "la-cuenta") {
        return Object.fromEntries(match.playerIds.map(id => [
            id, match.rounds.reduce((balance, round) => balance - (round.scores[id] ?? 0), initialSavings(match.playerIds.length)),
        ]));
    }
    return Object.fromEntries(
        match.playerIds.map((playerId) => [
            playerId,
            match.rounds.reduce((total, round) => total + (round.scores[playerId] ?? 0), 0),
        ]),
    );
}

export function isMatchFinished(match: ScoreGameMatch, scoreLimit = 100): boolean {
    if (match.rounds.length === 0 || match.playerIds.length === 0) return false;
    if (match.gameMode === "la-cuenta") {
        const leaders = billLeaders(match);
        return leaders.length === 1 || leaders.includes(match.rounds.at(-1)?.tieWinner ?? "");
    }
    if (match.gameMode === "love-letter") return getLoveLetterWinner(match) !== undefined;
    if (match.gameMode === "bang") return getBangWinner(match) !== undefined;
    if (match.gameMode === "7-wonders") {
        return match.rounds.length === 1 && match.playerIds.length >= 2 &&
            match.playerIds.every((id) => Number.isSafeInteger(match.rounds[0].scores[id]));
    }

    if (match.gameMode === "skull-king") {
        return match.rounds.length === 10 && match.rounds.every((round) =>
            (round.skullKingPhase === undefined || round.skullKingPhase === "complete") &&
            match.playerIds.every((playerId) =>
                Number.isInteger(round.bids?.[playerId]) &&
                (typeof round.bidHits?.[playerId] === "boolean" ||
                    Number.isInteger(round.tricks?.[playerId])) &&
                Number.isInteger(round.scores[playerId]),
            ),
        );
    }

    const roundsAreComplete = match.rounds.every((round) =>
        match.playerIds.every((playerId) => Number.isInteger(round.scores[playerId])),
    );

    return roundsAreComplete && Object.values(getMatchTotals(match)).some((total) => total >= scoreLimit);
}

export function getMatchWinners(
    match: ScoreGameMatch,
    players: Player[],
    scoreLimit = 100,
): Player[] {
    if (match.gameMode === "love-letter" || match.gameMode === "bang") {
        const winner = match.gameMode === "bang" ? getBangWinner(match) : getLoveLetterWinner(match);
        return players.filter((player) => player.id === winner);
    }
    if (!isMatchFinished(match, scoreLimit)) return [];

    const totals = getMatchTotals(match);
    if (match.gameMode === "la-cuenta") {
        const winner = match.rounds.at(-1)?.tieWinner ?? billLeaders(match)[0];
        return players.filter(player => player.id === winner);
    }
    const winningTotal = match.gameMode === "skull-king" || match.gameMode === "7-wonders"
        ? Math.max(...Object.values(totals))
        : Math.min(...Object.values(totals));
    return match.playerIds
        .filter((playerId) => totals[playerId] === winningTotal)
        .map((playerId) => players.find((player) => player.id === playerId))
        .filter((player): player is Player => player !== undefined);
}

export function getRoundWinners(round: ScoreRound, playerIds: string[], players: Player[]): Player[] {
    return getRoundLeaders(round, playerIds, players, false);
}

export function getRoundPointLeaders(round: ScoreRound, playerIds: string[], players: Player[]): Player[] {
    return getRoundLeaders(round, playerIds, players, true);
}

function getRoundLeaders(
    round: ScoreRound,
    playerIds: string[],
    players: Player[],
    highestWins: boolean,
): Player[] {
    const scores = playerIds
        .map((playerId) => ({ playerId, score: round.scores[playerId] }))
        .filter((entry): entry is { playerId: string; score: number } =>
            typeof entry.score === "number",
        );

    if (scores.length !== playerIds.length || scores.length === 0) return [];

    const winningScore = highestWins
        ? Math.max(...scores.map((entry) => entry.score))
        : Math.min(...scores.map((entry) => entry.score));
    return scores
        .filter((entry) => entry.score === winningScore)
        .map((entry) => players.find((player) => player.id === entry.playerId))
        .filter((player): player is Player => player !== undefined);
}

export function getSkullKingRoundScore(
    roundNumber: number,
    bid: number,
    bidHit: boolean,
    bonus: number,
): number {
    if (bid === 0) {
        return (bidHit ? roundNumber * 10 : -roundNumber * 10) + bonus;
    }

    return (bidHit ? bid * 20 : -bid * 10) + bonus;
}

export function getLegacySkullKingRoundScore(
    roundNumber: number,
    bid: number,
    tricks: number,
    capturedPirates: number,
    mermaidCapturedSkullKing: boolean,
): number {
    if (bid === 0) {
        return tricks === 0 ? roundNumber * 10 : -roundNumber * 10;
    }
    if (bid !== tricks) return -Math.abs(bid - tricks) * 10;
    return bid * 20 + capturedPirates * 30 + (mermaidCapturedSkullKing ? 50 : 0);
}

export function formatMatchDate(date: string): string {
    return new Intl.DateTimeFormat("ca-ES", {
        dateStyle: "medium",
        timeStyle: "short",
    }).format(new Date(date));
}
