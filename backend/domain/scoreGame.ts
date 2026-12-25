export type ScoreRound = {
    id: string;
    scores: Record<string, number | null>;
    bill?: number;
    tieWinner?: string;
    skullKingPhase?: "bids" | "scores" | "complete";
    bids?: Record<string, number | null>;
    bidHits?: Record<string, boolean>;
    bonuses?: Record<string, number | null>;
    tricks?: Record<string, number | null>;
    capturedPirates?: Record<string, number | null>;
    mermaidCapturedSkullKing?: Record<string, boolean>;
};

export type ScoreGameMatch = {
    id: string;
    createdAt: string;
    playerIds: string[];
    rounds: ScoreRound[];
    gameMode?: "skull-king" | "love-letter" | "7-wonders" | "bang" | "la-cuenta";
};
