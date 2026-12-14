import assert from "node:assert/strict";
import { test } from "node:test";
import { blankRound, completeSkullKingRounds, recalculateRound, skullKingPhase, withPlayers } from "../src/features/score-game/matchEditing.ts";
import { isMatchFinished } from "../src/features/score-game/model.ts";
import type { ScoreGameMatch, ScoreRound } from "../src/types/scoreGame.ts";

const ids = ["a", "b"];
const match: ScoreGameMatch = {
    gameMode: "skull-king", id: "skull", createdAt: new Date().toISOString(), playerIds: ids, rounds: [],
};

test("Les apostes no puntuen fins al segon pas i l'encert comença a Sí", () => {
    const round = blankRound(ids, true);
    assert.deepEqual(round.bidHits, { a: true, b: true });
    const bid = recalculateRound({ ...round, bids: { a: 2, b: 0 } }, 3, ids);
    assert.deepEqual(bid.scores, { a: null, b: null });
    const scored = recalculateRound({ ...bid, skullKingPhase: "scores" }, 3, ids);
    assert.deepEqual(scored.scores, { a: 40, b: 30 });
    const revised = recalculateRound({ ...scored, skullKingPhase: "bids", bidHits: { a: false, b: true }, bonuses: { b: 5 } }, 3, ids);
    assert.deepEqual(revised.scores, { a: null, b: null });
    assert.deepEqual(recalculateRound({ ...revised, skullKingPhase: "scores" }, 3, ids).scores, { a: -20, b: 35 });
});

test("Es pot editar la desena ronda abans de finalitzar", () => {
    const rounds = Array.from({ length: 10 }, (_, index) =>
        recalculateRound({ ...blankRound(ids, true), skullKingPhase: index === 9 ? "scores" : "complete" }, index + 1, ids));
    assert.equal(isMatchFinished({ ...match, rounds }), false);
    const finished = completeSkullKingRounds({ ...match, rounds });
    assert.equal(isMatchFinished(finished), true);
    const legacy = finished.rounds.map((round) => ({ ...round, skullKingPhase: undefined }));
    assert.equal(isMatchFinished({ ...match, rounds: legacy }), true);
});

test("Els jugadors nous i les rondes anteriors conserven els valors correctes", () => {
    const legacy: ScoreRound = { id: "old", scores: { a: -10, b: -30 }, tricks: { a: 1, b: 1 }, bids: { a: 2, b: 0 } };
    assert.equal(skullKingPhase(legacy), "complete");
    assert.deepEqual(recalculateRound(legacy, 3, ids).scores, legacy.scores);
    const resized = withPlayers({ ...match, rounds: [blankRound(ids, true)] }, [...ids, "c"]);
    assert.equal(resized.rounds[0].bidHits?.c, true);
    assert.equal(resized.rounds[0].bids?.c, 0);
    assert.equal(resized.rounds[0].scores.c, null);
});
